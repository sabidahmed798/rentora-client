"use client";

import { useEffect } from "react";
import { Suspense } from "react";

import { LoginForm } from "@/components/login-form";
import { authClient } from "@/lib/auth-client";

export default function Page() {
  useEffect(() => {
    document.title = "Login | Rentora";

    let description = document.querySelector('meta[name="description"]');

    if (!description) {
      description = document.createElement("meta");
      description.setAttribute("name", "description");
      document.head.appendChild(description);
    }

    description.setAttribute("content", "Sign in to your Rentora account.");
  }, []);

  return (
    <main className="grid min-h-screen bg-slate-50 lg:grid-cols-2">
      {/* Left Side - Branding */}
      <section className="flex min-h-[420px] flex-col justify-center bg-gradient-to-br from-indigo-700 to-indigo-900 px-8 py-12 text-white sm:px-12 lg:min-h-screen lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <p className="mb-8 text-xl font-extrabold tracking-tight">Rentora</p>

          <h1 className="max-w-md text-4xl leading-tight font-extrabold tracking-tight sm:text-5xl">
            Rent smarter. List what you own.
          </h1>

          <p className="mt-5 max-w-sm text-sm leading-7 text-indigo-100">
            One account for renting equipment and earning from your own
            equipment. Find the right tools for every project.
          </p>

          {/* Equipment Illustration */}
          <div className="mt-9 flex h-56 max-w-sm items-center justify-center overflow-hidden rounded-2xl bg-indigo-200 shadow-xl">
            <svg
              viewBox="0 0 400 300"
              className="h-full w-full"
              xmlns="http://www.w3.org/2000/svg"
            >
              <rect width="400" height="300" fill="#c7d2fe" />

              <circle cx="320" cy="65" r="35" fill="#fde68a" />

              <ellipse cx="105" cy="62" rx="45" ry="13" fill="#eef2ff" />

              <path
                d="M0 205 Q100 145 190 195 T400 185 V300 H0Z"
                fill="#818cf8"
              />

              <path d="M0 245 H400 V300 H0Z" fill="#312e81" />

              {/* Excavator body */}
              <rect
                x="145"
                y="178"
                width="125"
                height="55"
                rx="8"
                fill="#4f46e5"
              />

              <rect
                x="150"
                y="150"
                width="65"
                height="40"
                rx="8"
                fill="#eef2ff"
              />

              <path d="M160 160 H205 L222 190 H160Z" fill="#c7d2fe" />

              {/* Excavator arm */}
              <path
                d="M265 190 L310 135 L350 185"
                stroke="#4338ca"
                strokeWidth="13"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />

              <path d="M350 185 L365 190 L350 220 L333 215Z" fill="#1e1b4b" />

              {/* Wheels */}
              <rect
                x="130"
                y="228"
                width="170"
                height="30"
                rx="15"
                fill="#1e1b4b"
              />

              <circle cx="160" cy="243" r="10" fill="#6366f1" />
              <circle cx="215" cy="243" r="10" fill="#6366f1" />
              <circle cx="270" cy="243" r="10" fill="#6366f1" />
            </svg>
          </div>
        </div>
      </section>

      {/* Right Side - Login */}
      <section className="flex min-h-[500px] items-center justify-center bg-slate-50 px-6 py-14 sm:px-12 lg:min-h-screen">
        <div className="w-full max-w-md">
          <h2 className="text-3xl font-bold tracking-tight text-slate-900">
            Welcome back
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            Sign in to continue to your Rentora account.
          </p>

          <div className="mt-8">
            {/* Login Form */}
            <Suspense fallback={null}>
              <LoginForm />
            </Suspense>

            {/* Google Sign In */}
            <div className="mt-6">
              <div className="relative mb-5">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-slate-200" />
                </div>

                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-slate-50 px-3 text-slate-500">
                    Or continue with
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  authClient.signIn.social({
                    provider: "google",
                    callbackURL: "/",
                  })
                }
                className="group relative flex h-12 w-full items-center justify-center gap-3 overflow-hidden rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition-all duration-300 hover:border-slate-300 hover:bg-slate-50 hover:shadow-md active:scale-[0.98]"
              >
                <svg
                  viewBox="0 0 48 48"
                  className="size-5 shrink-0 transition-transform duration-300 group-hover:scale-110"
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.72 7.18l7.28 5.65c4.25-3.92 7.48-9.72 7.48-17.3Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.54 28.59A14.4 14.4 0 0 1 9.5 24c0-1.59.27-3.13.76-4.59l-7.7-5.97A23.9 23.9 0 0 0 0 24c0 3.86.93 7.5 2.56 10.56l7.98-5.97Z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.47 0 11.9-2.13 15.86-5.8l-7.28-5.65c-2.02 1.35-4.6 2.15-8.58 2.15-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 43.62 14.62 48 24 48Z"
                  />
                </svg>

                <span className="tracking-wide">Continue with Google</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
