import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import {
  Button,
  Input,
  Badge,
  ProgressBar,
  Modal,
  DataTable,
  EmptyState,
  Toast,
} from "@/components/ui";

describe("DEVQUEST UI Primitives", () => {
  it("renders Button with loading state and disables clicks", () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Submit
      </Button>
    );
    const btn = screen.getByRole("button", { name: "Submit" });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("binds Input label, error, and aria-invalid properly", () => {
    render(<Input label="GitHub URL" error="Invalid URL" />);
    const input = screen.getByLabelText("GitHub URL");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Invalid URL");
  });

  it("renders ProgressBar with clamped ARIA values", () => {
    render(<ProgressBar value={150} max={100} label="Domain Progress" />);
    const bar = screen.getByRole("progressbar", { name: "Domain Progress" });
    expect(bar).toHaveAttribute("aria-valuenow", "100");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
  });

  it("closes Modal on Escape key", () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Confirm Action">
        <p>Body</p>
      </Modal>
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("renders DataTable emptyState when rows are empty and Badge/Toast variants", () => {
    render(
      <div>
        <Badge variant="first-blood">First Blood</Badge>
        <Toast variant="success" title="Saved" />
        <DataTable
          columns={[
            { key: "name", header: "Name", render: (r: { id: string; name: string }) => r.name },
          ]}
          rows={[]}
          getRowKey={(r) => r.id}
          emptyState={<EmptyState title="No items" description="Create your first item." />}
        />
      </div>
    );
    expect(screen.getByText("First Blood")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
    expect(screen.getByText("No items")).toBeInTheDocument();
  });
});
