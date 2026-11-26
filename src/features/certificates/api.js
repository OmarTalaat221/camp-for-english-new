import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { post, rows } from "@/lib/http";
import { uploadMedia } from "@/lib/media";
import { useAuth } from "@/features/auth/AuthContext";

const key = (studentId) => ["student", String(studentId), "certificates"];

export const useCertificates = (studentId) =>
  useQuery({
    queryKey: key(studentId),
    enabled: !!studentId,
    queryFn: async () => rows(await post("/admin/certificates/select_certificates.php", { student_id: studentId })),
  });

// Uploads the PDF, then saves its link against the student.
export const useAddCertificate = (studentId) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ file, levelId, onProgress }) => {
      const link = await uploadMedia("file", file, { onProgress });
      return post("/admin/certificates/add_certificates.php", {
        student_id: studentId,
        certificate_link: link,
        level_id: levelId || "",
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key(studentId) }),
  });
};

export const useDeleteCertificate = (studentId) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (certificateId) =>
      post("/admin/certificates/delete_certificates.php", { certificate_id: certificateId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key(studentId) }),
  });
};

// certificateData.php answers with the student object itself (no status),
// and the photo as raw base64. When the student has no photo the PHP prints a
// warning before the JSON, so the body can arrive as text; the JSON is dug
// out of it rather than failing the whole page.
const parseLoose = (data) => {
  if (data && typeof data === "object") return data;
  const text = String(data || "");
  const at = text.indexOf("{");
  if (at < 0) return null;
  try {
    return JSON.parse(text.slice(at));
  } catch {
    return null;
  }
};

export const useCertificateData = (studentId) => {
  const { adminId } = useAuth();
  return useQuery({
    queryKey: ["student", String(studentId), "certificate-data"],
    enabled: !!studentId,
    queryFn: async () => {
      const data = parseLoose(
        await post("/admin/certificateData.php", { student_id: studentId, admin_id: adminId })
      );
      if (!data || !data.student_id) throw new Error("This student's certificate data couldn't be loaded.");
      const levels = (Array.isArray(data.levels_data) ? data.levels_data : []).filter((l) => l && l.level_id != null);
      const image = typeof data.image === "string" && data.image.length > 100 ? `data:image/jpeg;base64,${data.image}` : null;
      return {
        name: data.name || "",
        phone: data.phone || "",
        branch: data.branch_data?.branch_name || "",
        image,
        levels,
      };
    },
  });
};
