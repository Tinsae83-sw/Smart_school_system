"use client";

import { useEffect, useState } from "react";
import { useStudent } from "../StudentContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { studentTranslations } from "@/translations/student";
import { resolveFileUrl } from "@/lib/api";
import { v, validateForm } from "@/lib/validation";
import {
  FileText,
  Video,
  Image as ImageIcon,
  File,
  Download,
  Calendar,
  FolderOpen,
  Search,
} from "lucide-react";

export default function StudentNotes() {
  const { authFetch } = useStudent();
  const { language } = useLanguage();
  const t = studentTranslations[language === "am" ? "am" : "en"].notes;
  const [notes, setNotes] = useState<any[]>([]);
  const [materials, setMaterials] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<"notes" | "materials">("materials");

  // Note editing state
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [noteSearch, setNoteSearch] = useState("");
  const [noteErrors, setNoteErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    loadNotes();
    loadMaterials();
  }, []);

  async function loadNotes() {
    try {
      const data = await authFetch("/api/student/notes");
      setNotes(data);
    } catch {
      setNotes([]);
    }
  }

  async function loadMaterials() {
    try {
      const data = await authFetch("/api/student/materials");
      setMaterials(data);
    } catch {
      setMaterials([]);
    }
  }

  // FR-S35: Create/Save Note
  async function handleSaveNote() {
    // Matches backend noteBody rules: title 1-200 chars, content required <= 20000 chars
    const { isValid, errors } = validateForm(
      { title: noteTitle, content: noteContent },
      {
        title: [
          v.required("Title"),
          v.maxLength(200, "Title"),
        ],
        content: [
          v.required("Content"),
          v.maxLength(20000, "Content"),
        ],
      }
    );
    setNoteErrors(errors);
    if (!isValid) {
      setFeedback(t.correctNoteFields);
      return;
    }
    try {
      if (editingNoteId) {
        await authFetch(`/api/student/notes/${editingNoteId}`, {
          method: "PUT",
          body: JSON.stringify({ title: noteTitle, content: noteContent }),
        });
        setFeedback(t.noteUpdated);
      } else {
        await authFetch("/api/student/notes", {
          method: "POST",
          body: JSON.stringify({ title: noteTitle, content: noteContent }),
        });
        setFeedback(t.noteSaved);
      }
      setNoteTitle("");
      setNoteContent("");
      setEditingNoteId(null);
      setNoteErrors({});
      loadNotes();
    } catch (error) {
      setFeedback((error as Error).message);
    }
  }

  // FR-S36: Edit Note
  function handleEditNote(note: any) {
    setEditingNoteId(note.note_id);
    setNoteTitle(note.title);
    setNoteContent(note.content);
  }

  // FR-S36: Delete Note
  async function handleDeleteNote(noteId: number) {
    try {
      await authFetch(`/api/student/notes/${noteId}`, { method: "DELETE" });
      setFeedback(t.noteDeleted);
      loadNotes();
    } catch (error) {
      setFeedback((error as Error).message);
    }
  }

  function getFileIcon(fileType: string) {
    switch (fileType) {
      case "PDF":
        return <FileText className="w-5 h-5 text-red-500" />;
      case "VIDEO":
        return <Video className="w-5 h-5 text-orange-500" />;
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.title}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t.subtitle}</p>
      </div>

      {feedback && (
        <div className={`rounded-2xl p-4 text-sm ${feedback === t.noteUpdated || feedback === t.noteSaved || feedback === t.noteDeleted ? "bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 text-orange-800 dark:text-orange-300" : "bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300"}`}>
          {feedback}
        </div>
      )}

      {/* Tab Navigation */}
      <div className="flex gap-2">
        {(["materials", "notes"] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
              activeTab === tab ? "bg-orange-600 text-white" : "bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
            }`}
          >
            {tab === "materials" ? t.materials : t.myNotes}
          </button>
        ))}
      </div>

      {activeTab === "materials" && (
        <div className="space-y-3">
          {materials.length > 0 ? (
            materials.map((material: any) => (
              <div key={material.material_id} className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="p-2 bg-slate-100 dark:bg-slate-700 rounded-lg">
                        {getFileIcon(material.file_type)}
                      </div>
                      <div>
                        <h3 className="font-semibold text-slate-900 dark:text-white">{material.title}</h3>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="rounded-full bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-400 px-2 py-0.5 text-xs font-medium border border-orange-100 dark:border-orange-800">
                            {material.subject_name}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">{material.class_name}</span>
                        </div>
                      </div>
                    </div>
                    {material.description && (
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">{material.description}</p>
                    )}
                    <div className="flex items-center gap-4 mt-3 text-xs text-slate-400 dark:text-slate-500">
                      <div className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {new Date(material.uploaded_at).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                  {material.file_url && (
                    <a
                      href={resolveFileUrl(material.file_url) || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 transition"
                    >
                      <Download className="w-4 h-4" />
                      {t.download}
                    </a>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-8 text-center">
              <FolderOpen className="w-16 h-16 mx-auto text-slate-300 dark:text-slate-600 mb-4" />
              <p className="text-slate-500 dark:text-slate-400">{t.noMaterials}</p>
            </div>
          )}
        </div>
      )}

      {activeTab === "notes" && (
        <div className="space-y-6">
          {/* FR-S35, S36: Note Editor */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">
              {editingNoteId ? t.editNote : t.createNote}
            </h2>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.noteTitleLabel}</label>
                <input
                  value={noteTitle}
                  onChange={(e) => {
                    setNoteTitle(e.target.value);
                    setNoteErrors((prev) => ({ ...prev, title: "" }));
                  }}
                  className={`w-full rounded-xl border px-4 py-2.5 text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-900 ${
                    noteErrors.title ? "border-red-500" : "border-slate-300 dark:border-slate-600"
                  }`}
                  placeholder={t.noteTitlePlaceholder}
                />
                {noteErrors.title && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">{noteErrors.title}</p>
                )}
              </div>
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">{t.contentLabel}</label>
                  <span className="text-xs text-slate-400">
                    {noteContent.length} {t.chars} • {noteContent.trim() ? noteContent.trim().split(/\s+/).length : 0} {t.words}
                  </span>
                </div>
                <textarea
                  value={noteContent}
                  onChange={(e) => {
                    setNoteContent(e.target.value);
                    setNoteErrors((prev) => ({ ...prev, content: "" }));
                  }}
                  rows={6}
                  className={`w-full rounded-xl border px-4 py-3 text-sm text-slate-900 dark:text-white resize-y bg-white dark:bg-slate-900 ${
                    noteErrors.content ? "border-red-500" : "border-slate-300 dark:border-slate-600"
                  }`}
                  placeholder={t.noteContentPlaceholder}
                />
                {noteErrors.content && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">{noteErrors.content}</p>
                )}
              </div>
              <div className="flex gap-3">
                <button
                  onClick={handleSaveNote}
                  className="rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 transition"
                >
                  {editingNoteId ? t.updateNote : t.saveNote}
                </button>
                {editingNoteId && (
                  <button
                    onClick={() => { setEditingNoteId(null); setNoteTitle(""); setNoteContent(""); }}
                    className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                  >
                    {t.cancel}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Search Notes */}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              value={noteSearch}
              onChange={(e) => setNoteSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full pl-9 pr-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          {/* Notes List */}
          <div className="space-y-3">
            {notes.filter(n =>
              !noteSearch.trim() ||
              n.title.toLowerCase().includes(noteSearch.toLowerCase()) ||
              n.content.toLowerCase().includes(noteSearch.toLowerCase())
            ).length > 0 ? (
              notes
                .filter(n =>
                  !noteSearch.trim() ||
                  n.title.toLowerCase().includes(noteSearch.toLowerCase()) ||
                  n.content.toLowerCase().includes(noteSearch.toLowerCase())
                )
                .map((note) => (
                  <div key={note.note_id} className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1">
                        <h3 className="font-semibold text-slate-900 dark:text-white">{note.title}</h3>
                        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{note.content}</p>
                        <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">
                          {new Date(note.updated_at || note.created_at).toLocaleString()}
                        </p>
                      </div>
                      <div className="flex gap-2 flex-shrink-0">
                        <button
                          onClick={() => handleEditNote(note)}
                          className="rounded-lg bg-slate-100 dark:bg-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600 transition"
                        >
                          {t.edit}
                        </button>
                        <button
                          onClick={() => handleDeleteNote(note.note_id)}
                          className="rounded-lg bg-red-50 dark:bg-red-900/20 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/30 transition"
                        >
                          {t.delete}
                        </button>
                      </div>
                    </div>
                  </div>
                ))
            ) : (
              <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-8 text-center">
                <p className="text-slate-500 dark:text-slate-400">
                  {noteSearch ? t.noSearchResults : t.noNotes}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
