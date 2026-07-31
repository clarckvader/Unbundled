"use client";

import Link from "next/link";
import { Zap } from "lucide-react";
import { Button } from "@/components/ui/button";

export function EmptyResources() {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed bg-card px-6 py-16 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-primary/30 text-primary">
        <Zap className="h-6 w-6" />
      </div>
      <h2 className="text-xl font-semibold">No resources yet</h2>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        Register an endpoint, set a price and access duration, and start collecting payments in USDC
        or any SPL mint.
      </p>
      <Button asChild className="mt-6">
        <Link href="/resources/new">Register your first resource</Link>
      </Button>
    </div>
  );
}
