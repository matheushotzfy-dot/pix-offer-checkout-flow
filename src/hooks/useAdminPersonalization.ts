import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface AdminProfile {
  id: string;
  user_id: string;
  display_name: string;
  personal_title: string;
  sound_enabled: boolean;
  sound_volume: number;
  sale_sound_enabled: boolean;
  goal_sound_enabled: boolean;
  celebrations_enabled: boolean;
  focus_mode_enabled: boolean;
}

export interface FocusMessage {
  id: string;
  message: string;
  position: number;
  is_active: boolean;
  is_featured: boolean;
}

export type GoalMetric = "revenue" | "orders" | "ticket" | "conversion";
export type GoalPeriod = "daily" | "weekly" | "monthly";

export interface AdminGoal {
  id: string;
  title: string;
  metric: GoalMetric;
  period: GoalPeriod;
  target_value: number;
  is_primary: boolean;
  is_active: boolean;
  position: number;
}

const defaultProfile = (userId: string): Omit<AdminProfile, "id"> => ({
  user_id: userId,
  display_name: "Chefe",
  personal_title: "Construindo o próximo nível",
  sound_enabled: false,
  sound_volume: 35,
  sale_sound_enabled: true,
  goal_sound_enabled: true,
  celebrations_enabled: true,
  focus_mode_enabled: false,
});

export function useAdminPersonalization(enabled: boolean) {
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [messages, setMessages] = useState<FocusMessage[]>([]);
  const [goals, setGoals] = useState<AdminGoal[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth.user?.id;
    if (!userId) {
      setLoading(false);
      return;
    }

    const [profileResult, messagesResult, goalsResult] = await Promise.all([
      supabase.from("admin_profiles").select("*").eq("user_id", userId).maybeSingle(),
      supabase.from("admin_focus_messages").select("id,message,position,is_active,is_featured").eq("user_id", userId).is("archived_at", null).order("position"),
      supabase.from("admin_goals").select("id,title,metric,period,target_value,is_primary,is_active,position").eq("user_id", userId).eq("is_active", true).order("position"),
    ]);

    let nextProfile = profileResult.data as AdminProfile | null;
    if (!nextProfile && !profileResult.error) {
      const created = await supabase.from("admin_profiles").insert(defaultProfile(userId)).select("*").single();
      nextProfile = created.data as AdminProfile | null;
    }
    setProfile(nextProfile);
    setMessages((messagesResult.data ?? []) as FocusMessage[]);
    setGoals((goalsResult.data ?? []) as AdminGoal[]);
    setLoading(false);
  }, [enabled]);

  useEffect(() => { void load(); }, [load]);

  const updateProfile = useCallback(async (patch: Partial<AdminProfile>) => {
    if (!profile) return false;
    const optimistic = { ...profile, ...patch };
    setProfile(optimistic);
    const { error } = await supabase.from("admin_profiles").update(patch).eq("id", profile.id);
    if (error) {
      setProfile(profile);
      return false;
    }
    return true;
  }, [profile]);

  const saveMessage = useCallback(async (message: string, id?: string) => {
    if (!profile) return false;
    const clean = message.trim();
    if (!clean) return false;
    const result = id
      ? await supabase.from("admin_focus_messages").update({ message: clean }).eq("id", id)
      : await supabase.from("admin_focus_messages").insert({ user_id: profile.user_id, message: clean, position: messages.length });
    if (!result.error) await load();
    return !result.error;
  }, [load, messages.length, profile]);

  const archiveMessage = useCallback(async (id: string) => {
    const { error } = await supabase.from("admin_focus_messages").update({ archived_at: new Date().toISOString() }).eq("id", id);
    if (!error) await load();
    return !error;
  }, [load]);

  const saveGoal = useCallback(async (goal: Omit<AdminGoal, "id" | "position" | "is_active">, id?: string) => {
    if (!profile) return false;
    if (goal.is_primary) {
      await supabase.from("admin_goals").update({ is_primary: false }).eq("user_id", profile.user_id);
    }
    const payload = { ...goal, is_active: true };
    const result = id
      ? await supabase.from("admin_goals").update(payload).eq("id", id)
      : await supabase.from("admin_goals").insert({ ...payload, user_id: profile.user_id, position: goals.length });
    if (!result.error) await load();
    return !result.error;
  }, [goals.length, load, profile]);

  const archiveGoal = useCallback(async (id: string) => {
    const { error } = await supabase.from("admin_goals").update({ is_active: false }).eq("id", id);
    if (!error) await load();
    return !error;
  }, [load]);

  return { profile, messages, goals, loading, updateProfile, saveMessage, archiveMessage, saveGoal, archiveGoal, reload: load };
}