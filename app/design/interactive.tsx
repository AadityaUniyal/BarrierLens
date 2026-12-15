"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Tabs } from "@/components/ui/tabs";

export function DialogDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open dialog</Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Cancel this audit?"
        description="The worker stops after the current step. Evidence already recorded is kept."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Keep running
            </Button>
            <Button variant="danger" onClick={() => setOpen(false)}>
              Cancel audit
            </Button>
          </>
        }
      >
        Focus stays inside this dialog until it closes, then returns to the button that opened it.
      </Dialog>
    </>
  );
}

export function TabsDemo() {
  return (
    <Tabs
      label="Finding evidence"
      items={[
        { id: "steps", label: "Reproduction", content: <p className="m-0 text-sm text-fg-muted">Tab ×4 from “Email” returns focus to “Email” instead of reaching “Continue”.</p> },
        { id: "element", label: "Element", content: <code className="text-sm">button.modal-close[aria-label=&quot;Cancel&quot;]</code> },
        { id: "wcag", label: "WCAG", content: <p className="m-0 text-sm text-fg-muted">2.1.2 No Keyboard Trap (Level A)</p> },
      ]}
    />
  );
}
