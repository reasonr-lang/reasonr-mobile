// The assistant's chat on the phone (compiler plan 0045, T4), the web's
// on React Native: a button opens it; the answers link the instructions,
// and a command the assistant proposes runs once the user confirms it.
// The labels are the UI tests' (assistant:open, assistant:input, …).
import { useState } from "react";
import { Linking, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useAssistant, useT, type Api } from "@tycheg/reasonr-core";
import { labelProps } from "./host";
import { tokens } from "./theme";

const label = (rr: string) => labelProps({ testID: rr, accessibilityLabel: rr });

export function AssistantChat({ api }: { api: Api }) {
  const t = useT();
  const chat = useAssistant(api);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const send = () => {
    const q = text;
    setText("");
    void chat.send(q);
  };
  return (
    <>
      <Pressable {...label("assistant:open")} accessibilityRole="button" onPress={() => setOpen(true)}
        style={{ position: "absolute", right: 16, bottom: 96, backgroundColor: tokens.accent, borderRadius: 24, paddingVertical: 10, paddingHorizontal: 16 }}>
        <Text style={{ color: "#fff", fontWeight: "600" }}>{t("assistant")}</Text>
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View {...label("assistant")} style={{ flex: 1, paddingTop: 48, backgroundColor: tokens.background }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 8 }}>
            <Text style={{ fontSize: 18, fontWeight: "600" }}>{t("assistant")}</Text>
            <Pressable {...label("assistant:close")} onPress={() => setOpen(false)}><Text style={{ fontSize: 18 }}>×</Text></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 12, gap: 8 }}>
            {chat.entries.map((e, i) => (
              <View key={i} {...label(e.role === "user" ? "assistant:asked" : "assistant:reply")}
                style={{ alignSelf: e.role === "user" ? "flex-end" : "flex-start", maxWidth: "85%", borderRadius: 10, padding: 10,
                  backgroundColor: e.role === "user" ? "#e6f4ff" : tokens.card }}>
                <Text>{e.text}</Text>
                {e.links?.map((l) => (
                  <Pressable key={l.url} {...label("assistant:link")} onPress={() => void Linking.openURL(l.url)}>
                    <Text style={{ color: tokens.accent, marginTop: 4 }}>{l.title}</Text>
                  </Pressable>
                ))}
                {e.proposal && !e.answered && (
                  <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
                    <Pressable {...label("assistant:confirm")} disabled={chat.busy} onPress={() => void chat.confirm(e.proposal!.id)}
                      style={{ backgroundColor: tokens.accent, borderRadius: 8, padding: 8 }}>
                      <Text style={{ color: "#fff" }}>{t("confirm")}: {e.proposal.title}</Text>
                    </Pressable>
                    <Pressable {...label("assistant:cancel")} disabled={chat.busy} onPress={() => void chat.cancel(e.proposal!.id)}
                      style={{ borderWidth: 1, borderColor: tokens.line, borderRadius: 8, padding: 8 }}>
                      <Text>{t("cancel")}</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            ))}
            {chat.busy && <Text style={{ color: tokens.muted }}>…</Text>}
          </ScrollView>
          <View style={{ flexDirection: "row", gap: 6, padding: 10, borderTopWidth: 1, borderTopColor: tokens.line }}>
            <TextInput {...label("assistant:input")} value={text} onChangeText={setText} placeholder={t("askAssistant")} onSubmitEditing={send}
              style={{ flex: 1, borderWidth: 1, borderColor: tokens.line, borderRadius: 8, padding: 8, backgroundColor: tokens.card }} />
            <Pressable {...label("assistant:send")} disabled={chat.busy || !text.trim()} onPress={send}
              style={{ justifyContent: "center", paddingHorizontal: 12, backgroundColor: tokens.accent, borderRadius: 8 }}>
              <Text style={{ color: "#fff" }}>{t("send")}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}
