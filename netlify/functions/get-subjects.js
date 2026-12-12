import { supabase, json, getSession } from "./_lib.js";
export const handler = async (event) => {
  if (event.httpMethod !== "GET")
    return json(405, { error: "Method not allowed" });
  const session = await getSession(event);
  if (!session || !["teacher", "admin"].includes(session.role))
    return json(401, { error: "Please verify your email first." });
  const { data, error } = await supabase
    .from("subjects")
    .select(
      "id,semester_id,subject_code,category,subject_name,subject_type,credits",
    )
    .eq("is_active", true)
    .order("semester_id")
    .order("subject_type")
    .order("display_order");
  if (error) return json(500, { error: "Unable to load subjects." });
  return json(200, { subjects: data });
};
