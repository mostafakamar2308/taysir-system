"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Search, Phone, X, Loader2 } from "lucide-react";
import { createChatRoom, searchChatAccounts } from "@/actions/chat";
import { toast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Role } from "@/types/user";
import type { ChatAccount, ChatRoomView } from "@/types/chat";
import { chatRoleKey } from "./chatUtils";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (room: ChatRoomView) => void;
}

export function NewChatDialog({ open, onOpenChange, onCreated }: Props) {
  const t = useTranslations("Chat");
  const [query, setQuery] = useState("");
  const [accounts, setAccounts] = useState<ChatAccount[]>([]);
  const [selectedAccounts, setSelectedAccounts] = useState<ChatAccount[]>([]);
  const [title, setTitle] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timeout = setTimeout(async () => {
      if (cancelled) return;
      setLoading(true);
      try {
        const res = await searchChatAccounts(query);
        if (cancelled) return;
        if (res.ok) {
          setAccounts(res.data);
        } else {
          setAccounts([]);
          toast({
            title: t("searchAccountsError"),
            description: res.error,
            variant: "destructive",
          });
        }
      } catch (err) {
        if (cancelled) return;
        setAccounts([]);
        toast({
          title: t("searchAccountsError"),
          description: err instanceof Error ? err.message : undefined,
          variant: "destructive",
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [open, query, t]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setQuery("");
      setAccounts([]);
      setSelectedAccounts([]);
      setTitle("");
    }
    onOpenChange(nextOpen);
  };

  const toggleAccount = (account: ChatAccount) => {
    setSelectedAccounts((prev) =>
      prev.some((selected) => selected.id === account.id)
        ? prev.filter((selected) => selected.id !== account.id)
        : [...prev, account],
    );
  };

  const handleSubmit = async () => {
    if (selectedAccounts.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      const res = await createChatRoom({
        userIds: selectedAccounts.map((account) => account.id),
        title: selectedAccounts.length >= 2 ? title.trim() || null : null,
      });
      if (!res.ok) {
        toast({
          title: t("createChatError"),
          description: res.error,
          variant: "destructive",
        });
        return;
      }
      toast({
        title: res.data.existed ? t("existingChatOpened") : t("chatCreated"),
      });
      onCreated(res.data.room);
      handleOpenChange(false);
    } catch (err) {
      toast({
        title: t("createChatError"),
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const hint =
    selectedAccounts.length === 0
      ? t("selectAccountHint")
      : selectedAccounts.length === 1
        ? t("privateChatHint")
        : t("groupChatHint");

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader className="text-right">
          <DialogTitle>{t("newChatTitle")}</DialogTitle>
          <DialogDescription>{t("newChatDescription")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("searchAccountsPlaceholder")}
              className="pl-8"
              autoComplete="off"
            />
          </div>

          {selectedAccounts.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-muted-foreground">
                {t("selectedAccounts")}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selectedAccounts.map((account) => (
                  <Badge
                    key={account.id}
                    variant="secondary"
                    className="gap-1 pe-1"
                  >
                    <span>{account.name || t("unknown")}</span>
                    <button
                      type="button"
                      onClick={() => toggleAccount(account)}
                      className="rounded-full hover:bg-muted p-0.5"
                      aria-label={t("removeAccount")}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            </div>
          )}

          <div className="max-h-64 overflow-y-auto rounded-md border border-border divide-y divide-border">
            {loading ? (
              <div className="flex items-center justify-center gap-2 p-6 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                {t("loadingAccounts")}
              </div>
            ) : accounts.length === 0 ? (
              <div className="p-6 text-center text-sm text-muted-foreground">
                {t("noAccounts")}
              </div>
            ) : (
              accounts.map((account) => {
                const selected = selectedAccounts.some(
                  (item) => item.id === account.id,
                );
                return (
                  <button
                    key={account.id}
                    type="button"
                    onClick={() => toggleAccount(account)}
                    className="flex w-full items-start gap-3 p-3 text-right text-sm hover:bg-accent transition-colors"
                  >
                    <Checkbox
                      checked={selected}
                      tabIndex={-1}
                      className="pointer-events-none mt-0.5"
                    />
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">
                          {account.name || t("unknown")}
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {t(`roles.${chatRoleKey(account.role)}`)}
                        </Badge>
                      </div>
                      {account.username && (
                        <div className="text-xs text-muted-foreground">
                          @{account.username}
                        </div>
                      )}
                      {account.role === Role.Student &&
                        account.groups.length > 0 && (
                          <div className="text-xs text-muted-foreground">
                            {t("accountGroups", {
                              groups: account.groups.join("، "),
                            })}
                          </div>
                        )}
                      {account.role === Role.Tutor && account.phone && (
                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Phone className="h-3 w-3" />
                          <span dir="ltr">{account.phone}</span>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <p className="text-xs text-muted-foreground">{hint}</p>

          {selectedAccounts.length >= 2 && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                {t("groupTitleLabel")}
              </label>
              <Input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={t("groupTitlePlaceholder")}
                maxLength={120}
              />
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            {t("cancel")}
          </Button>
          <Button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={selectedAccounts.length === 0 || submitting}
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? t("creatingChat") : t("createChat")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
