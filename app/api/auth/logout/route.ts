import type { NextRequest } from "next/server";
import { buildAuthDepsFromRequest, toServiceNextResponse } from "@/lib/auth/http";
import { handleLogout } from "@/lib/auth/service";

export async function POST(request: NextRequest) {
  const { deps } = await buildAuthDepsFromRequest(request);
  const result = await handleLogout(deps);
  return toServiceNextResponse(result);
}
