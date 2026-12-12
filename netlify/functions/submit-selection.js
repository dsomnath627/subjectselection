import { supabase, json, readBody, getSession } from './_lib.js';
export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
  const session = await getSession(event);
  if (!session || session.role !== 'teacher') return json(401, { error: 'Teacher login required.' });
  const { designation, subjectIds } = readBody(event);
  if (!['Assistant Professor','Technical Assistant'].includes(designation)) return json(400, { error: 'Choose a valid designation.' });
  if (!Array.isArray(subjectIds) || subjectIds.length < 1 || subjectIds.length > 50 || subjectIds.some(x => typeof x !== 'string')) return json(400, { error: 'Select at least one valid subject.' });
  const uniqueIds = [...new Set(subjectIds)];
  const { data: subjects, error: subjectError } = await supabase.from('subjects').select('id').in('id', uniqueIds).eq('is_active', true);
  if (subjectError || subjects.length !== uniqueIds.length) return json(400, { error: 'One or more selected subjects are invalid.' });
  const { data: rpcId, error: rpcError } = await supabase.rpc('replace_teacher_submission', {
    p_teacher_email: session.email,
    p_designation: designation,
    p_subject_ids: uniqueIds
  });
  if (!rpcError && rpcId) {
    return json(200, { message: 'Your subject selection has been submitted successfully.', submissionId: rpcId });
  }
  const { data: existing } = await supabase.from('teacher_submissions').select('id').eq('teacher_email', session.email).eq('status','submitted').maybeSingle();
  let submissionId = existing?.id;
  if (submissionId) {
    const { error: updateError } = await supabase.from('teacher_submissions').update({ designation, updated_at: new Date().toISOString() }).eq('id', submissionId);
    if (updateError) return json(500, { error: 'Could not update submission.' });
    const { error: deleteError } = await supabase.from('submission_subjects').delete().eq('submission_id', submissionId);
    if (deleteError) return json(500, { error: 'Could not replace selected subjects.' });
  } else {
    const { data, error: insertError } = await supabase.from('teacher_submissions').insert({ teacher_email: session.email, designation }).select('id').single();
    if (insertError) return json(500, { error: 'Could not save submission.' });
    submissionId = data.id;
  }
  const { error: linkError } = await supabase.from('submission_subjects').insert(uniqueIds.map(subject_id => ({ submission_id: submissionId, subject_id })));
  if (linkError) return json(500, { error: 'Submission was created but subjects could not be saved. Contact the administrator.' });
  return json(200, { message: 'Your subject selection has been submitted successfully.', submissionId });
};
