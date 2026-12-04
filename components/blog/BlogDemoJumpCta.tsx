"use client";

import { useEffect, useState } from "react";

export function BlogDemoJumpCta() {
  const [formVisible, setFormVisible] = useState(false);

  useEffect(() => {
    const form = document.getElementById("blog-demo-form");
    if (!form || !("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(
      ([entry]) => setFormVisible(entry.isIntersecting),
      { threshold: 0.01 },
    );
    observer.observe(form);
    return () => observer.disconnect();
  }, []);

  if (formVisible) return null;

  return (
    <a
      href="#blog-demo-form"
      className="fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 rounded-xl bg-[#213f91] px-5 py-3.5 text-center text-sm font-bold text-white shadow-lg lg:hidden"
    >
      Book a Free Counselling Call
    </a>
  );
}
