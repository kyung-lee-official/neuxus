import { Outlet } from "react-router-dom";
import { NeuxusShell } from "@/neuxus/components/neuxus-shell";

export function NeuxusLayout() {
  return (
    <NeuxusShell>
      <Outlet />
    </NeuxusShell>
  );
}
