import { Suspense } from "react";
import { AuthShell } from "@/components/layout/AuthShell";
import { LoginForm } from "@/components/forms/LoginForm";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Login",
  description: "Log in to your Remedial One account.",
  path: "/login",
  noIndex: true,
});

export default function LoginPage() {
  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Pick up your learning journey right where you left off."
      description="Log in to view your sessions, mentors, and progress."
      image={{
        src: "/images/Welcome Back to Your Learning Journey.webp",
        alt: "Welcome back: pick up your learning journey right where you left off. A mentor teaching a live 1-to-1 online class on a laptop, beside Maths, Science and English books.",
      }}
    >
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
