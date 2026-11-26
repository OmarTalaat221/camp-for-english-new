import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post } from "@/lib/http";

export const INSTRUCTION_TYPES = [
  { value: "text", label: "Text" },
  { value: "image", label: "Images" },
  { value: "video", label: "Video" },
  { value: "voice", label: "Voice" },
  { value: "file_attachment", label: "PDF / PPT" },
];

export const typeLabel = (v) => INSTRUCTION_TYPES.find((t) => t.value === v)?.label || "Text";

export const useGroupInstructions = (groupId) =>
  useQuery({
    queryKey: ["instructions", String(groupId)],
    enabled: !!groupId,
    queryFn: async () => {
      const res = await get("/admin/instructions/select_group_instructions.php", { group_id: groupId });
      const list = Array.isArray(res?.data) ? res.data : [];
      // The endpoint has no ORDER BY; newest first reads naturally.
      return [...list].sort((a, b) => Number(b.id) - Number(a.id));
    },
  });

const useInstructionMutation = (groupId, fn) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["instructions", String(groupId)] }),
  });
};

// Adding one notifies every student in the group (server side). Editing doesn't.
export const useSaveInstruction = (groupId) =>
  useInstructionMutation(groupId, ({ id, title, type, content }) => {
    const body = { instruction_type: type, group_id: groupId, instruction: content, title };
    return id
      ? post("/admin/instructions/edit_group_instructions.php", { ...body, id })
      : post("/admin/instructions/add_group_instructions.php", body);
  });

export const useDeleteInstruction = (groupId) =>
  useInstructionMutation(groupId, (id) => post("/admin/instructions/delete_instruction.php", { id }));
