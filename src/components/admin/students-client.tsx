"use client";

import { StudentPasswordForm } from "./student-password-form";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, DataTable, EmptyState, Input, Toast } from "@/components/ui";

export interface StudentRow {
  id: string;
  email: string;
  full_name: string | null;
  username: string | null;
  status: string;
  total_xp: number;
  roles: string[];
}

export function AdminStudentsClient({ initialStudents }: { initialStudents: StudentRow[] }) {
  const router = useRouter();
  const [students, setStudents] = React.useState<StudentRow[]>(initialStudents);
  const [passwordStudent, setPasswordStudent] = React.useState<StudentRow | null>(null);

  React.useEffect(() => {
    setStudents(initialStudents);
  }, [initialStudents]);
  const [email, setEmail] = React.useState("");
  const [fullName, setFullName] = React.useState("");
  const [csvContent, setCsvContent] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<{
    variant: "success" | "error";
    title: string;
    description: string;
  } | null>(null);

  async function handleCreateStudent(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), full_name: fullName.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({
          variant: "error",
          title: "Provision failed",
          description: json?.error?.message || "Could not provision student.",
        });
        return;
      }
      setEmail("");
      setFullName("");
      if (json?.data?.student) {
        const created = json.data.student as Omit<StudentRow, "total_xp" | "roles">;
        setStudents((prev) => [
          { ...created, total_xp: 0, roles: ["student"] },
          ...prev.filter((s) => s.id !== created.id),
        ]);
      }
      setNotice({
        variant: "success",
        title: "Student provisioned",
        description: "Account created with status invited.",
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleCsvImport(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/students/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv_content: csvContent }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({
          variant: "error",
          title: "Import failed",
          description: json?.error?.message || "Invalid CSV input.",
        });
        return;
      }
      setCsvContent("");
      setNotice({
        variant: "success",
        title: "CSV import finished",
        description: `Created ${json.data.created}, skipped ${json.data.skipped}, errors ${json.data.errors.length}.`,
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus(student: StudentRow) {
    const nextStatus = student.status === "suspended" ? "active" : "suspended";
    const res = await fetch(`/api/v1/admin/students/${student.id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: nextStatus,
        reason: `Updated to ${nextStatus} via Admin Control Center`,
      }),
    });
    if (res.ok) {
      setStudents((prev) =>
        prev.map((s) => (s.id === student.id ? { ...s, status: nextStatus } : s))
      );
      router.refresh();
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {notice && (
        <Toast variant={notice.variant} title={notice.title} description={notice.description} />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-4">
          <h2 className="text-base font-semibold text-[var(--color-primary)]">
            Invite Single Student
          </h2>
          <form onSubmit={handleCreateStudent} className="flex flex-col gap-3">
            <Input
              label="Full name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Button type="submit" loading={busy}>
              Provision student
            </Button>
          </form>
        </Card>

        <Card className="flex flex-col gap-4">
          <h2 className="text-base font-semibold text-[var(--color-primary)]">CSV Bulk Import</h2>
          <form onSubmit={handleCsvImport} className="flex flex-col gap-3">
            <textarea
              aria-label="Student CSV data"
              rows={4}
              value={csvContent}
              onChange={(e) => setCsvContent(e.target.value)}
              placeholder={"email,full_name,username\nstudent1@edu.dev,Student One,student_1"}
              className="w-full rounded-[6px] border border-[var(--color-border-subtle)] p-2.5 font-mono text-xs"
            />
            <Button type="submit" variant="navy" loading={busy}>
              Import CSV
            </Button>
          </form>
        </Card>
      </div>

      {passwordStudent && (
        <StudentPasswordForm
          key={passwordStudent.id}
          student={passwordStudent}
          onClose={() => setPasswordStudent(null)}
        />
      )}

      <DataTable
        columns={[
          {
            key: "student",
            header: "Student",
            render: (r) => (
              <div>
                <p className="font-medium text-[var(--color-primary)]">{r.full_name || r.email}</p>
                <p className="text-xs text-[var(--color-text-secondary)]">{r.email}</p>
              </div>
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (r) => (
              <Badge variant={r.status === "active" ? "success" : "warning"}>{r.status}</Badge>
            ),
          },
          { key: "xp", header: "XP", render: (r) => <span>{r.total_xp}</span> },
          {
            key: "actions",
            header: "Action",
            render: (r) => (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => toggleStatus(r)}>
                  {r.status === "suspended" ? "Activate" : "Suspend"}
                </Button>
                {r.roles.every((role) => role === "student") &&
                  ["active", "invited"].includes(r.status) && (
                    <Button size="sm" variant="secondary" onClick={() => setPasswordStudent(r)}>
                      Set password
                    </Button>
                  )}
              </div>
            ),
          },
        ]}
        rows={students}
        getRowKey={(r) => r.id}
        emptyState={
          <EmptyState title="No students found" description="Provision students above." />
        }
      />
    </div>
  );
}
