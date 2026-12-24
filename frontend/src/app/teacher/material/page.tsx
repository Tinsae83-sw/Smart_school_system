"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getToken } from "@/lib/auth";
import { API_BASE, authFetch } from "../shared";
import { 
  Upload, 
  FileText, 
  Video, 
  Image as ImageIcon, 
  Trash2, 
  X, 
  File, 
  FolderOpen,
  Calendar,
  Download,
  CheckCircle,
  AlertCircle
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { teacherTranslations } from "@/translations/teacher";
import { v, validateForm } from "@/lib/validation";

const MATERIAL_CATEGORIES = ["NOTES", "TEXTBOOK", "REFERENCE", "ASSIGNMENT", "EXAM"] as const;

export default function MaterialPage() {
  const router = useRouter();
  const { language } = useLanguage();
  const t = teacherTranslations[language];
  const fmt = (s: string, vars: Record<string, string | number>) =>
    Object.entries(vars).reduce((acc, [k, v]) => acc.replace(`{${k}}`, String(v)), s);
  const categoryLabels: Record<string, string> = {
    NOTES: t.catNotes,
    TEXTBOOK: t.catTextbook,
    REFERENCE: t.catReference,
    ASSIGNMENT: t.catAssignment,
    EXAM: t.catExamPaper,
  };
  const [token, setToken] = useState("");
  const [classes, setClasses] = useState<any[]>([]);
  const [selectedClasses, setSelectedClasses] = useState<number[]>([]);
  const [materials, setMaterials] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    category: "NOTES",
    file_type: "PDF"
  });
  const [message, setMessage] = useState({ text: "", type: "" });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [materialToDelete, setMaterialToDelete] = useState<{ id: number; title: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const savedToken = getToken("TEACHER");
    if (!savedToken) {
      router.push("/login");
      return;
    }
    setToken(savedToken);
    loadClasses(savedToken);
  }, [router]);

  async function loadClasses(token: string) {
    try {
      const data = await authFetch("/api/teacher/classes", {}, token);
      setClasses(data);
      if (data.length > 0) {
        setSelectedClasses([data[0].class_id]);
      }
    } catch (e) { console.error(e); }
    setLoading(false);
  }

  async function loadMaterials() {
    if (selectedClasses.length === 0) return;
    try {
      const materialsPromises = selectedClasses.map(classId =>
        authFetch(`/api/teacher/materials?classId=${classId}`, {}, token)
      );
      const results = await Promise.all(materialsPromises);
      const allMaterials = results.flat();
      setMaterials(allMaterials || []);
    } catch (e) { console.error(e); }
  }

  useEffect(() => {
    if (selectedClasses.length > 0) {
      loadMaterials();
    }
  }, [selectedClasses]);

  function getFileIcon(fileType: string) {
    switch (fileType) {
      case "PDF":
        return <FileText className="w-5 h-5 text-red-500" />;
      case "VIDEO":
        return <Video className="w-5 h-5 text-purple-500" />;
      case "IMAGE":
        return <ImageIcon className="w-5 h-5 text-blue-500" />;
      case "DOCX":
        return <FileText className="w-5 h-5 text-blue-600" />;
      case "PPTX":
        return <FileText className="w-5 h-5 text-orange-500" />;
      default:
        return <File className="w-5 h-5 text-gray-500" />;
    }
  }

  function formatFileSize(bytes: number) {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + " " + sizes[i];
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(true);
  }

  function handleDragLeave(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleFileSelect(files[0]);
    }
  }

  function handleFileSelect(file: File) {
    setSelectedFile(file);
    const extension = file.name.split(".").pop()?.toUpperCase() || "PDF";
    setFormData({ ...formData, file_type: extension, title: formData.title || file.name.split(".")[0] });
  }

  function handleRemoveFile() {
    setSelectedFile(null);
  }

  function getGradeLevel(className: string = ""): string {
    const match = className.match(/Grade\s*(\d+)/i) || className.match(/(\d+)/);
    return match ? match[1] : className;
  }

  function handleClassSelect(targetCls: any, isChecked: boolean) {
    const targetClassName = targetCls.school_class?.class_name || targetCls.class_name || "";
    const targetGrade = getGradeLevel(targetClassName);
    const targetSubject = (targetCls.subject?.subject_name || targetCls.subject || "").toLowerCase().trim();
    const targetSubjectId = targetCls.subject_id || targetCls.subject?.subject_id;

    // Find every class of the same grade level with the same subject
    const matchingClasses = classes.filter((c: any) => {
      const cName = c.school_class?.class_name || c.class_name || "";
      const cGrade = getGradeLevel(cName);
      const cSubject = (c.subject?.subject_name || c.subject || "").toLowerCase().trim();
      const cSubjectId = c.subject_id || c.subject?.subject_id;

      const sameGrade = targetGrade && cGrade ? targetGrade === cGrade : targetClassName === cName;
      const sameSubj = targetSubjectId && cSubjectId ? targetSubjectId === cSubjectId : targetSubject === cSubject;

      return sameGrade && sameSubj;
    });

    const matchingIds = matchingClasses.map((c: any) => c.class_id || c.school_class?.class_id || c.class_subject_id);

    if (isChecked) {
      const newSelected = Array.from(new Set([...selectedClasses, ...matchingIds]));
      setSelectedClasses(newSelected);
    } else {
      setSelectedClasses(selectedClasses.filter((id) => !matchingIds.includes(id)));
    }
  }

  async function handleUploadMaterial(e: React.FormEvent) {
    e.preventDefault();

    // Client-side validation (matches backend validateCourseMaterial rules)
    const { isValid, errors } = validateForm(
      {
        title: formData.title,
        description: formData.description,
        category: formData.category,
      },
      {
        title: [
          v.required(t.materialTitle),
          v.minLength(3, t.materialTitle),
          v.maxLength(200, t.materialTitle),
        ],
        description: [v.maxLength(2000, t.description)],
        category: [v.enum(MATERIAL_CATEGORIES, t.categoryLabel)],
      }
    );

    const nextErrors: Record<string, string> = { ...errors };
    if (!selectedFile) nextErrors.file = t.errSelectFile;
    if (selectedClasses.length === 0) nextErrors.classes = t.errSelectTargetClass;
    setFieldErrors(nextErrors);

    if (!isValid || !selectedFile || selectedClasses.length === 0) {
      const firstError =
        nextErrors.title ||
        nextErrors.description ||
        nextErrors.category ||
        nextErrors.file ||
        nextErrors.classes ||
        t.errCorrectFields;
      setMessage({ text: firstError, type: "error" });
      return;
    }
    setMessage({ text: "", type: "" });

    setIsUploading(true);
    setUploadProgress(0);
    setMessage({ text: "", type: "" });

    try {
      const uploadPromises = selectedClasses.map(async (classId) => {
        const formDataToSend = new FormData();
        formDataToSend.append("file", selectedFile);
        formDataToSend.append("title", formData.title);
        formDataToSend.append("description", formData.description);
        formDataToSend.append("category", formData.category);
        formDataToSend.append("file_type", formData.file_type);
        formDataToSend.append("class_id", classId.toString());

        const response = await fetch(`${API_BASE}/api/teacher/materials`, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${token}`
          },
          body: formDataToSend
        });

        if (!response.ok) throw new Error(`Upload failed for class ${classId}`);
        return response.json();
      });

      await Promise.all(uploadPromises);

      setMessage({ text: fmt(t.materialUploaded, { count: selectedClasses.length }), type: "success" });
      setShowUploadForm(false);
      setSelectedFile(null);
      setFormData({ title: "", description: "", category: "NOTES", file_type: "PDF" });
      setFieldErrors({});
      loadMaterials();
    } catch (e) {
      setMessage({ text: t.errUploadMaterial, type: "error" });
      console.error(e);
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  }

  function handleDeleteMaterial(material: any) {
    setMaterialToDelete({ id: material.material_id, title: material.title });
  }

  async function confirmDeleteMaterial() {
    if (!materialToDelete) return;
    setIsDeleting(true);
    try {
      await authFetch(`/api/teacher/materials/${materialToDelete.id}`, {
        method: "DELETE"
      }, token);
      setMessage({ text: t.materialDeleted, type: "success" });
      loadMaterials();
    } catch (e) {
      setMessage({ text: t.errDeleteMaterial, type: "error" });
      console.error(e);
    } finally {
      setIsDeleting(false);
      setMaterialToDelete(null);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-slate-600 dark:text-slate-300 font-medium">{t.loadingMaterials}</p>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900">
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <FolderOpen className="w-8 h-8 text-orange-600" />
            <h1 className="text-3xl font-bold text-slate-900 dark:text-white">{t.studyMaterials}</h1>
          </div>
          <p className="text-slate-600 dark:text-slate-300 ml-11">{t.materialsSubtitle}</p>
        </div>

        {/* Class Selection */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-none p-6 mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-orange-600" />
              {t.targetClasses}
            </label>
            <span className="text-xs text-orange-600 dark:text-orange-400 font-medium bg-orange-50 dark:bg-orange-950/40 px-2.5 py-1 rounded-full">
              ⚡ {t.autoSelectNote}
            </span>
          </div>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {classes.map((cls: any) => {
              const classId = cls.class_id || cls.school_class?.class_id || cls.class_subject_id;
              const isSelected = selectedClasses.includes(classId);
              const className = cls.school_class?.class_name || cls.class_name;
              const subjectName = cls.subject?.subject_name || cls.subject;
              const gradeLevel = getGradeLevel(className);

              return (
                <label
                  key={classId}
                  className={`flex items-center gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${
                    isSelected
                      ? "border-orange-500 bg-orange-50 dark:bg-orange-900/30 shadow-none"
                      : "border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 hover:border-orange-300 dark:hover:border-orange-500"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={(e) => handleClassSelect(cls, e.target.checked)}
                    className="w-5 h-5 rounded border-slate-300 dark:border-slate-600 text-orange-600 focus:ring-orange-500"
                  />
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {className} - {subjectName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t.gradeLevelLabel} {gradeLevel} · {subjectName}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
          {fieldErrors.classes && (
            <p className="mt-3 text-xs font-medium text-red-600 dark:text-red-400">{fieldErrors.classes}</p>
          )}
        </div>

        {/* Upload Material Button */}
        <div className="mb-6">
          <button
            onClick={() => setShowUploadForm(!showUploadForm)}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-6 py-3 text-white font-semibold hover:bg-orange-700 transition shadow-lg shadow-orange-600/20 hover:shadow-orange-600/30"
          >
            {showUploadForm ? (
              <>
                <X className="w-5 h-5" />
                {t.cancel}
              </>
            ) : (
              <>
                <Upload className="w-5 h-5" />
                {t.uploadNewMaterial}
              </>
            )}
          </button>
        </div>

        {/* Upload Material Form */}
        {showUploadForm && (
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-lg p-6 mb-6">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-6 flex items-center gap-2">
              <Upload className="w-6 h-6 text-orange-600" />
              {t.uploadMaterial}
            </h2>
            <form onSubmit={handleUploadMaterial} className="space-y-5">
              {/* File Upload Area */}
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`relative border-2 border-dashed rounded-xl p-8 text-center transition-all ${
                  isDragging
                    ? "border-orange-500 bg-orange-50 dark:bg-orange-900/30"
                    : "border-slate-300 dark:border-slate-600 hover:border-orange-400 dark:hover:border-orange-500 bg-slate-50 dark:bg-slate-700"
                }`}
              >
                <input
                  type="file"
                  id="file-upload"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
                />
                {!selectedFile ? (
                  <label htmlFor="file-upload" className="cursor-pointer">
                    <Upload className="w-12 h-12 mx-auto text-slate-400 dark:text-slate-500 mb-4" />
                    <p className="text-slate-600 dark:text-slate-300 font-medium mb-2">
                      {t.dragDropFile}
                    </p>
                    <p className="text-slate-400 dark:text-slate-500 text-sm">
                      {t.supportedFiles}
                    </p>
                  </label>
                ) : (
                  <div className="flex items-center justify-between bg-white dark:bg-slate-700 rounded-lg p-4 border border-slate-200 dark:border-slate-600">
                    <div className="flex items-center gap-3">
                      {getFileIcon(formData.file_type)}
                      <div className="text-left">
                        <p className="font-medium text-slate-900 dark:text-white">{selectedFile.name}</p>
                        <p className="text-sm text-slate-500 dark:text-slate-400">{formatFileSize(selectedFile.size)}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveFile}
                      className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/30 text-red-500 dark:text-red-400 transition"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">{t.titleLabel}</label>
                  <input
                    type="text"
                    value={formData.title}
                    onChange={(e) => {
                      setFormData({ ...formData, title: e.target.value });
                      setFieldErrors((prev) => ({ ...prev, title: "" }));
                    }}
                    required
                    placeholder={t.titlePlaceholder}
                    className={`w-full rounded-xl border px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:border-transparent transition ${
                      fieldErrors.title
                        ? "border-red-500 focus:ring-red-500 bg-red-50/30 dark:bg-red-950/20"
                        : "border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 focus:ring-orange-500"
                    }`}
                  />
                  {fieldErrors.title && (
                    <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{fieldErrors.title}</p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">{t.categoryLabel}</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition"
                  >
                    <option value="NOTES">{t.catNotes}</option>
                    <option value="TEXTBOOK">{t.catTextbook}</option>
                    <option value="REFERENCE">{t.catReference}</option>
                    <option value="ASSIGNMENT">{t.catAssignment}</option>
                    <option value="EXAM">{t.catExamPaper}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">{t.description}</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => {
                    setFormData({ ...formData, description: e.target.value });
                    setFieldErrors((prev) => ({ ...prev, description: "" }));
                  }}
                  rows={3}
                  placeholder={t.descriptionPlaceholder}
                  className={`w-full rounded-xl border px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:border-transparent transition resize-none ${
                    fieldErrors.description
                      ? "border-red-500 focus:ring-red-500 bg-red-50/30 dark:bg-red-950/20"
                      : "border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 focus:ring-orange-500"
                  }`}
                />
                {fieldErrors.description && (
                  <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{fieldErrors.description}</p>
                )}
              </div>

              {fieldErrors.file && (
                <p className="text-xs font-medium text-red-600 dark:text-red-400 -mt-2">{fieldErrors.file}</p>
              )}
              {isUploading && (
                <div className="bg-slate-100 dark:bg-slate-700 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{t.uploading}</span>
                    <span className="text-sm text-slate-500 dark:text-slate-400">{uploadProgress}%</span>
                  </div>
                  <div className="w-full bg-slate-200 dark:bg-slate-600 rounded-full h-2">
                    <div
                      className="bg-orange-600 h-2 rounded-full transition-all duration-300"
                      style={{ width: `${uploadProgress}%` }}
                    ></div>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isUploading}
                className="w-full rounded-xl bg-orange-600 px-6 py-3 text-white font-semibold hover:bg-orange-700 transition shadow-lg shadow-orange-600/20 hover:shadow-orange-600/30 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isUploading ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    {t.uploading}
                  </>
                ) : (
                  <>
                    <Upload className="w-5 h-5" />
                    {t.uploadMaterial}
                  </>
                )}
              </button>
            </form>
          </div>
        )}

        {message.text && (
          <div className={`mb-4 flex items-center gap-2 rounded-xl px-4 py-3 ${message.type === "success" ? "bg-orange-50 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400" : "bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400"}`}>
            {message.type === "success" ? <CheckCircle className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
            <span className="text-sm font-medium">{message.text}</span>
          </div>
        )}

        {/* Materials List */}
        <div className="space-y-4">
          {materials.length === 0 ? (
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-12 text-center">
              <FolderOpen className="w-16 h-16 mx-auto text-slate-300 dark:text-slate-600 mb-4" />
              <h3 className="text-lg font-semibold text-slate-700 dark:text-slate-300 mb-2">{t.noMaterials}</h3>
              <p className="text-slate-500 dark:text-slate-400">{t.noMaterialsDesc}</p>
            </div>
          ) : (
            materials.map((material: any) => (
              <div
                key={material.material_id}
                className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-none transition-shadow p-6"
              >
                <div className="flex items-start gap-4">
                  <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-700 flex items-center justify-center">
                    {getFileIcon(material.file_type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">{material.title}</h3>
                        <p className="text-slate-600 dark:text-slate-300 text-sm mb-3 line-clamp-2">{material.description || t.noDescription}</p>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400 px-3 py-1 font-medium">
                            {categoryLabels[material.category] || material.category}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-400 px-3 py-1 font-medium">
                            {material.file_type}
                          </span>
                          <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                            <Calendar className="w-3 h-3" />
                            {new Date(material.uploaded_at).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleDeleteMaterial(material)}
                          className="flex items-center gap-2 rounded-xl bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 px-4 py-2 text-sm font-semibold hover:bg-red-100 dark:hover:bg-red-900/50 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                          {t.delete}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {materialToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/30">
                <Trash2 className="h-6 w-6 text-red-600 dark:text-red-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{t.delete}</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">{t.confirmDeleteMaterial}</p>
              </div>
            </div>
            <p
              className="mb-6 truncate rounded-xl bg-slate-50 dark:bg-slate-700 px-4 py-3 text-sm font-medium text-slate-700 dark:text-slate-200"
              title={materialToDelete.title}
            >
              {materialToDelete.title}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setMaterialToDelete(null)}
                disabled={isDeleting}
                className="flex-1 rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition disabled:opacity-50"
              >
                {t.cancel}
              </button>
              <button
                onClick={confirmDeleteMaterial}
                disabled={isDeleting}
                className="flex-1 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 transition disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isDeleting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    {t.delete}
                  </>
                ) : (
                  t.delete
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
