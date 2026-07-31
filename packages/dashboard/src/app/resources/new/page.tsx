"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { RegisterForm } from "@/components/resources/register-form";
import { Button } from "@/components/ui/button";

export default function NewResourcePage() {
  const { connected } = useWallet();
  const router = useRouter();

  useEffect(() => {
    if (!connected) router.replace("/");
  }, [connected, router]);

  if (!connected) return null;

  return (
    <div className="px-4 py-8 md:px-6">
      <div className="mx-auto mb-6 max-w-xl">
        <Button asChild variant="ghost" size="sm">
          <Link href="/resources">Cancel</Link>
        </Button>
      </div>
      <RegisterForm />
    </div>
  );
}
