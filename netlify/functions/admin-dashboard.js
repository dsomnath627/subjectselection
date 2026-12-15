import { supabase, json, getSession } from "./_lib.js";
export const handler = async (event) => {
  if (event.httpMethod !== "GET")
    return json(405, { error: "Method not allowed" });
  const session = await getSession(event);
  if (!session || session.role !== "admin")
    return json(403, { error: "Administrator access required." });
  const { data, error } = await supabase
    .from("teacher_submissions")
    .select(
      "id,teacher_email,designation,submitted_at,updated_at,status,submission_subjects(subjects(id,semester_id,subject_code,subject_name,subject_type))",
    )
    .eq("status", "submitted")
    .order("submitted_at", { ascending: false });
  if (error) return json(500, { error: "Unable to load dashboard records." });
  return json(200, { submissions: data });
};
