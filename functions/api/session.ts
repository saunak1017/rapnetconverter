import { session, type StaffEnv } from "../../server/staff";
export const onRequest: PagesFunction<StaffEnv> = ({ request, env }) => session(request, env);
