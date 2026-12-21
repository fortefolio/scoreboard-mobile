import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { Alert } from "react-native";
import { ReportModal } from "../../src/components/ReportModal";

const mockInvoke = vi.fn();
let mockUser: { id: string } | null = { id: "user-1" };

vi.mock("@/components/AuthProvider", () => ({
  useAuth: () => ({
    user: mockUser,
  }),
}));

vi.mock("@/lib/supabase/client", () => ({
  supabase: {
    functions: {
      invoke: (...args: any[]) => mockInvoke(...args),
    },
  },
}));

describe("Mobile ReportModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser = { id: "user-1" };
    mockInvoke.mockResolvedValue({ data: { reported: true }, error: null });
    vi.spyOn(Alert, "alert").mockImplementation(() => {});
  });

  it("submits report via report-content Edge Function", async () => {
    const onClose = vi.fn();
    render(
      <ReportModal
        visible={true}
        onClose={onClose}
        entityType="tournament"
        entityId="123e4567-e89b-12d3-a456-426614174000"
        entityLabel="Spring Open"
      />
    );

    fireEvent.click(screen.getByText("Spam ou evento falso"));
    fireEvent.change(screen.getByPlaceholderText("Adicionar contexto opcional"), {
      target: { value: "Spam tournament" },
    });
    fireEvent.click(screen.getByText("Enviar"));

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith("report-content", {
        body: {
          entityType: "tournament",
          entityId: "123e4567-e89b-12d3-a456-426614174000",
          reason: "spam",
          details: "Spam tournament",
        },
      });
      expect(screen.getByText("Denúncia enviada")).toBeTruthy();
    });

    fireEvent.click(screen.getByText("Feito"));
    expect(onClose).toHaveBeenCalled();
  });

  it("prompts guests to sign in", () => {
    mockUser = null;
    render(
      <ReportModal
        visible={true}
        onClose={vi.fn()}
        entityType="match"
        entityId="123e4567-e89b-12d3-a456-426614174000"
      />
    );

    fireEvent.click(screen.getByText("Enviar"));
    expect(mockInvoke).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith(
      "Sessão Necessária",
      "Inicie sessão para enviar uma denúncia."
    );
  });
});
