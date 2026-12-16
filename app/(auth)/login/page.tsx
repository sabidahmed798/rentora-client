import type { Metadata } from "next";

import { LoginScreen } from "./login-screen";

// The page itself is a server component so the title and description ship in
// the initial HTML — the screen handles everything client-side.
export const metadata: Metadata = {
  title: "Login",
  description: "Sign in to your Rentora account.",
};

export default function Page() {
  return <LoginScreen />;
}
