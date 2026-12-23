"use client";

import React, { useEffect, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { translateVpAdministrationOperation } from "@/translations/vp-administration-operations";
import { VP_ADMINISTRATION_API_BASE } from "@/lib/api";
import { v, validateForm, normalizePhone, type ValidationRules } from "@/lib/validation";

const API_BASE = VP_ADMINISTRATION_API_BASE;

type SecurityPersonnel = {
  security_id: number;
  user_id: number;
  employee_id: string;
  shift: string;
  patrol_route?: string;
  assigned_area?: string;
  is_active: boolean;
};

type VisitorLog = {
  visitor_id: number;
  visitor_name: string;
  visitor_type: string;
  purpose: string;
  person_to_visit: string;
  id_type?: string;
  id_number?: string;
  check_in_time: string;
  check_out_time?: string;
  phone_number?: string;
  vehicle_plate?: string;
  notes?: string;
};

type SafetyEquipment = {
  equipment_id: number;
  equipment_type: string;
  equipment_name: string;
  location: string;
  facility_id?: number;
  installation_date?: string;
  last_inspection?: string;
  next_inspection?: string;
  expiry_date?: string;
  status: string;
  notes?: string;
};

type CCTVCamera = {
  camera_id: number;
  camera_name: string;
  location: string;
  facility_id?: number;
  camera_type: string;
  ip_address?: string;
  status: string;
  last_checked?: string;
  notes?: string;
};

export default function SecurityPage() {
  const { language } = useLanguage();
  const tr = (value: string) => translateVpAdministrationOperation(value, language);
  const [activeTab, setActiveTab] = useState<"personnel" | "visitors" | "equipment" | "cctv">("personnel");
  const [personnel, setPersonnel] = useState<SecurityPersonnel[]>([]);
  const [visitors, setVisitors] = useState<VisitorLog[]>([]);
  const [equipment, setEquipment] = useState<SafetyEquipment[]>([]);
  const [cctv, setCCTV] = useState<CCTVCamera[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState<"visitor" | "equipment" | "cctv">("visitor");
  const [formData, setFormData] = useState({
    visitor_name: "",
    visitor_type: "PARENT",
    purpose: "",
    person_to_visit: "",
    id_type: "",
    id_number: "",
    phone_number: "",
    vehicle_plate: "",
    notes: "",
    equipment_type: "FIRE_EXTINGUISHER",
    equipment_name: "",
    location: "",
    status: "OPERATIONAL",
    camera_name: "",
    camera_type: "DOME",
    ip_address: "",
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const visitorTypes = ["PARENT", "CONTRACTOR", "OFFICIAL", "DELIVERY", "OTHER"];
  const idTypes = ["NATIONAL_ID", "PASSPORT", "DRIVING_LICENSE"];
  const equipmentTypes = ["FIRE_EXTINGUISHER", "SMOKE_DETECTOR", "FIRST_AID_KIT", "EMERGENCY_LIGHT"];
  const equipmentStatuses = ["OPERATIONAL", "EXPIRED", "DAMAGED", "NEEDS_INSPECTION"];
  const cameraTypes = ["DOME", "BULLET", "PTZ"];
  const cameraStatuses = ["OPERATIONAL", "OFFLINE", "MAINTENANCE"];
  const shifts = ["MORNING", "AFTERNOON", "NIGHT", "ROTATING"];

  async function fetchData() {
    setLoading(true);
    try {
      const [persRes, visRes, eqRes, cctvRes] = await Promise.all([
        fetch(`${API_BASE}/security-personnel`),
        fetch(`${API_BASE}/visitor-logs`),
        fetch(`${API_BASE}/safety-equipment`),
        fetch(`${API_BASE}/cctv-cameras`),
      ]);

      if (persRes.ok) setPersonnel(await persRes.json());
      if (visRes.ok) setVisitors(await visRes.json());
      if (eqRes.ok) setEquipment(await eqRes.json());
      if (cctvRes.ok) setCCTV(await cctvRes.json());
    } catch (error) {
      console.error("Failed to fetch security data:", error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchData();
  }, []);

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    setFormErrors(prev => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }

  function openModal(type: "visitor" | "equipment" | "cctv") {
    setModalType(type);
    setFormData({
      visitor_name: "",
      visitor_type: "PARENT",
      purpose: "",
      person_to_visit: "",
      id_type: "",
      id_number: "",
      phone_number: "",
      vehicle_plate: "",
      notes: "",
      equipment_type: "FIRE_EXTINGUISHER",
      equipment_name: "",
      location: "",
      status: "OPERATIONAL",
      camera_name: "",
      camera_type: "DOME",
      ip_address: "",
    });
    setFormErrors({});
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    let rules: ValidationRules;
    if (modalType === "visitor") {
      rules = {
        visitor_name: [v.required("Visitor name"), v.name("Visitor name"), v.noDigits("Visitor name"), v.maxLength(120, "Visitor name")],
        visitor_type: [v.required("Visitor type"), v.enum(visitorTypes, "Visitor type")],
        purpose: [v.required("Purpose"), v.maxLength(500, "Purpose")],
        person_to_visit: [v.required("Person to visit"), v.maxLength(120, "Person to visit")],
        id_type: [v.enum(idTypes, "ID type")],
        phone_number: [v.phone("Phone number")],
      };
    } else if (modalType === "equipment") {
      rules = {
        equipment_type: [v.required("Equipment type"), v.enum(equipmentTypes, "Equipment type")],
        equipment_name: [v.required("Equipment name"), v.maxLength(120, "Equipment name")],
        location: [v.required("Location"), v.maxLength(120, "Location")],
        status: [v.required("Status"), v.enum(equipmentStatuses, "Status")],
      };
    } else {
      rules = {
        camera_name: [v.required("Camera name"), v.maxLength(120, "Camera name")],
        location: [v.required("Location"), v.maxLength(120, "Location")],
        camera_type: [v.required("Camera type"), v.enum(cameraTypes, "Camera type")],
        ip_address: [v.pattern(/^(\d{1,3}\.){3}\d{1,3}$/, "IP address must be a valid IPv4 address.")],
        status: [v.required("Status"), v.enum(cameraStatuses, "Status")],
      };
    }
    const { isValid, errors } = validateForm(formData, rules);
    if (!isValid) {
      setFormErrors(errors);
      return;
    }
    setFormErrors({});
    try {
      let url = "";
      let payload = {};

      if (modalType === "visitor") {
        url = `${API_BASE}/visitor-logs`;
        payload = {
          visitor_name: formData.visitor_name,
          visitor_type: formData.visitor_type,
          purpose: formData.purpose,
          person_to_visit: formData.person_to_visit,
          id_type: formData.id_type || null,
          id_number: formData.id_number || null,
          phone_number: formData.phone_number ? (normalizePhone(formData.phone_number) || formData.phone_number) : null,
          vehicle_plate: formData.vehicle_plate || null,
          notes: formData.notes || null,
        };
      } else if (modalType === "equipment") {
        url = `${API_BASE}/safety-equipment`;
        payload = {
          equipment_type: formData.equipment_type,
          equipment_name: formData.equipment_name,
          location: formData.location,
          status: formData.status,
          notes: formData.notes || null,
        };
      } else if (modalType === "cctv") {
        url = `${API_BASE}/cctv-cameras`;
        payload = {
          camera_name: formData.camera_name,
          location: formData.location,
          camera_type: formData.camera_type,
          ip_address: formData.ip_address || null,
          status: formData.status,
          notes: formData.notes || null,
        };
      }

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setShowModal(false);
        setFormErrors({});
        fetchData();
      }
    } catch (error) {
      console.error("Failed to submit:", error);
    }
  }

  async function handleVisitorCheckout(visitorId: number) {
    try {
      const res = await fetch(`${API_BASE}/visitor-logs/${visitorId}/checkout`, { method: "POST" });
      if (res.ok) {
        fetchData();
      }
    } catch (error) {
      console.error("Failed to checkout visitor:", error);
    }
  }

  function getStatusColor(status: string) {
    switch (status) {
      case "OPERATIONAL": return "bg-emerald-50 text-emerald-700";
      case "OFFLINE": return "bg-rose-50 text-rose-700";
      case "MAINTENANCE": return "bg-amber-50 text-amber-700";
      case "EXPIRED": return "bg-rose-50 text-rose-700";
      case "DAMAGED": return "bg-rose-50 text-rose-700";
      case "NEEDS_INSPECTION": return "bg-amber-50 text-amber-700";
      default: return "bg-gray-50 text-gray-700";
    }
  }

  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{tr("Security & Safety Management")}</h1>
          <p className="mt-1 text-sm text-slate-500">{tr("Manage security personnel, visitors, safety equipment, and surveillance")}</p>
        </div>
      </div>

      <div className="mb-6 border-b border-slate-200">
        <nav className="flex gap-6">
          <button
            onClick={() => setActiveTab("personnel")}
            className={`pb-3 text-sm font-medium transition ${
              activeTab === "personnel"
                ? "border-b-2 border-purple-600 text-purple-600"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {tr("Security Personnel (")}{personnel.length})
          </button>
          <button
            onClick={() => setActiveTab("visitors")}
            className={`pb-3 text-sm font-medium transition ${
              activeTab === "visitors"
                ? "border-b-2 border-purple-600 text-purple-600"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {tr("Visitor Log (")}{visitors.length})
          </button>
          <button
            onClick={() => setActiveTab("equipment")}
            className={`pb-3 text-sm font-medium transition ${
              activeTab === "equipment"
                ? "border-b-2 border-purple-600 text-purple-600"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {tr("Safety Equipment (")}{equipment.length})
          </button>
          <button
            onClick={() => setActiveTab("cctv")}
            className={`pb-3 text-sm font-medium transition ${
              activeTab === "cctv"
                ? "border-b-2 border-purple-600 text-purple-600"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {tr("CCTV Cameras (")}{cctv.length})
          </button>
        </nav>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="text-slate-500">{tr("Loading...")}</div>
        </div>
      ) : (
        <>
          {activeTab === "personnel" && (
            <div className="rounded-2xl bg-white shadow-sm border border-slate-200">
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Employee ID")}</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Shift")}</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Patrol Route")}</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Assigned Area")}</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Status")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {personnel.map((person) => (
                      <tr key={person.security_id} className="hover:bg-slate-50">
                        <td className="px-6 py-4 text-sm font-medium text-slate-900">{person.employee_id}</td>
                        <td className="px-6 py-4 text-sm text-slate-600">{tr(person.shift)}</td>
                        <td className="px-6 py-4 text-sm text-slate-600">{person.patrol_route || "-"}</td>
                        <td className="px-6 py-4 text-sm text-slate-600">{person.assigned_area || "-"}</td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${person.is_active ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                            {person.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {personnel.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-6 py-12 text-center text-sm text-slate-400">
                          {tr("No security personnel found.")}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "visitors" && (
            <div className="rounded-2xl bg-white shadow-sm border border-slate-200">
              <div className="flex items-center justify-between p-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-700">{tr("Visitor Log")}</h3>
                <button
                  onClick={() => openModal("visitor")}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition"
                >
                  {tr("Register Visitor")}</button>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Name")}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Type")}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Purpose")}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Visiting")}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Check In")}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Check Out")}</th>
                      <th className="px-6 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visitors.map((visitor) => (
                      <tr key={visitor.visitor_id} className="hover:bg-slate-50">
                        <td className="px-6 py-3 text-sm font-medium text-slate-900">{visitor.visitor_name}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{tr(visitor.visitor_type)}</td>
                        <td className="px-6 py-3 text-sm text-slate-600 max-w-xs truncate">{visitor.purpose}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{visitor.person_to_visit}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{new Date(visitor.check_in_time).toLocaleString()}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{visitor.check_out_time ? new Date(visitor.check_out_time).toLocaleString() : "-"}</td>
                        <td className="px-6 py-3 text-right">
                          {!visitor.check_out_time && (
                            <button
                              onClick={() => handleVisitorCheckout(visitor.visitor_id)}
                              className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 transition"
                            >
                              {tr("Check Out")}</button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {visitors.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-6 py-12 text-center text-sm text-slate-400">
                          {tr("No visitors logged. Click \"Register Visitor\" to get started.")}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "equipment" && (
            <div className="rounded-2xl bg-white shadow-sm border border-slate-200">
              <div className="flex items-center justify-between p-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-700">{tr("Safety Equipment")}</h3>
                <button
                  onClick={() => openModal("equipment")}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition"
                >
                  {tr("Add Equipment")}</button>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Name")}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Type")}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Location")}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Next Inspection")}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Status")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {equipment.map((eq) => (
                      <tr key={eq.equipment_id} className="hover:bg-slate-50">
                        <td className="px-6 py-3 text-sm font-medium text-slate-900">{eq.equipment_name}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{tr(eq.equipment_type.replace(/_/g, " "))}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{eq.location}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{eq.next_inspection || "-"}</td>
                        <td className="px-6 py-3">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${getStatusColor(eq.status)}`}>
                            {tr(eq.status)}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {equipment.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-6 py-12 text-center text-sm text-slate-400">
                          {tr("No safety equipment found.")}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "cctv" && (
            <div className="rounded-2xl bg-white shadow-sm border border-slate-200">
              <div className="flex items-center justify-between p-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-700">{tr("CCTV Cameras")}</h3>
                <button
                  onClick={() => openModal("cctv")}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition"
                >
                  {tr("Add Camera")}</button>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Camera Name")}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Location")}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Type")}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("IP Address")}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{tr("Status")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {cctv.map((camera) => (
                      <tr key={camera.camera_id} className="hover:bg-slate-50">
                        <td className="px-6 py-3 text-sm font-medium text-slate-900">{camera.camera_name}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{camera.location}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{tr(camera.camera_type)}
                        </td>
                        <td className="px-6 py-3 text-sm text-slate-600">{camera.ip_address || "-"}</td>
                        <td className="px-6 py-3">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${getStatusColor(camera.status)}`}>
                            {tr(camera.status)}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {cctv.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-6 py-12 text-center text-sm text-slate-400">
                          {tr("No CCTV cameras found.")}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">
                {modalType === "visitor" && tr("Register Visitor")}
                {modalType === "equipment" && tr("Add Safety Equipment")}
                {modalType === "cctv" && tr("Add CCTV Camera")}
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {modalType === "visitor" && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Visitor Name *")}</label>
                    <input
                      type="text"
                      name="visitor_name"
                      value={formData.visitor_name}
                      onChange={handleInputChange}
                      required
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.visitor_name ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500"}`}
                    />
                    {formErrors.visitor_name && <p className="mt-1 text-xs text-red-600">{formErrors.visitor_name}</p>}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Visitor Type *")}</label>
                      <select
                        name="visitor_type"
                        value={formData.visitor_type}
                        onChange={handleInputChange}
                        required
                        className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.visitor_type ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500"}`}
                      >
                        {visitorTypes.map(type => (
                          <option key={type} value={type}>{tr(type)}</option>
                        ))}
                      </select>
                      {formErrors.visitor_type && <p className="mt-1 text-xs text-red-600">{formErrors.visitor_type}</p>}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Person to Visit *")}</label>
                      <input
                        type="text"
                        name="person_to_visit"
                        value={formData.person_to_visit}
                        onChange={handleInputChange}
                        required
                        className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.person_to_visit ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500"}`}
                      />
                      {formErrors.person_to_visit && <p className="mt-1 text-xs text-red-600">{formErrors.person_to_visit}</p>}
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Purpose *")}</label>
                    <textarea
                      name="purpose"
                      value={formData.purpose}
                      onChange={handleInputChange}
                      required
                      rows={2}
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.purpose ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500"}`}
                    />
                    {formErrors.purpose && <p className="mt-1 text-xs text-red-600">{formErrors.purpose}</p>}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{tr("ID Type")}</label>
                      <select
                        name="id_type"
                        value={formData.id_type}
                        onChange={handleInputChange}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      >
                        <option value="">{tr("Select ID type")}</option>
                        {idTypes.map(type => (
                          <option key={type} value={type}>{tr(type.replace(/_/g, " "))}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{tr("ID Number")}</label>
                      <input
                        type="text"
                        name="id_number"
                        value={formData.id_number}
                        onChange={handleInputChange}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Phone Number")}</label>
                      <input
                        type="tel"
                        name="phone_number"
                        value={formData.phone_number}
                        onChange={handleInputChange}
                        className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.phone_number ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500"}`}
                      />
                      {formErrors.phone_number && <p className="mt-1 text-xs text-red-600">{formErrors.phone_number}</p>}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Vehicle Plate")}</label>
                      <input
                        type="text"
                        name="vehicle_plate"
                        value={formData.vehicle_plate}
                        onChange={handleInputChange}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>
                  </div>
                </>
              )}

              {modalType === "equipment" && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Equipment Type *")}</label>
                      <select
                        name="equipment_type"
                        value={formData.equipment_type}
                        onChange={handleInputChange}
                        required
                        className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.equipment_type ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500"}`}
                      >
                        {equipmentTypes.map(type => (
                          <option key={type} value={type}>{tr(type.replace(/_/g, " "))}</option>
                        ))}
                      </select>
                      {formErrors.equipment_type && <p className="mt-1 text-xs text-red-600">{formErrors.equipment_type}</p>}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Equipment Name *")}</label>
                      <input
                        type="text"
                        name="equipment_name"
                        value={formData.equipment_name}
                        onChange={handleInputChange}
                        required
                        className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.equipment_name ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500"}`}
                      />
                      {formErrors.equipment_name && <p className="mt-1 text-xs text-red-600">{formErrors.equipment_name}</p>}
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Location *")}</label>
                    <input
                      type="text"
                      name="location"
                      value={formData.location}
                      onChange={handleInputChange}
                      required
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.location ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500"}`}
                    />
                    {formErrors.location && <p className="mt-1 text-xs text-red-600">{formErrors.location}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Status *")}</label>
                    <select
                      name="status"
                      value={formData.status}
                      onChange={handleInputChange}
                      required
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.status ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500"}`}
                    >
                      {equipmentStatuses.map(status => (
                        <option key={status} value={status}>{tr(status.replace(/_/g, " "))}</option>
                      ))}
                    </select>
                      {formErrors.status && <p className="mt-1 text-xs text-red-600">{formErrors.status}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Notes")}</label>
                    <textarea
                      name="notes"
                      value={formData.notes}
                      onChange={handleInputChange}
                      rows={2}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                </>
              )}

              {modalType === "cctv" && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Camera Name *")}</label>
                    <input
                      type="text"
                      name="camera_name"
                      value={formData.camera_name}
                      onChange={handleInputChange}
                      required
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.camera_name ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500"}`}
                    />
                    {formErrors.camera_name && <p className="mt-1 text-xs text-red-600">{formErrors.camera_name}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Location *")}</label>
                    <input
                      type="text"
                      name="location"
                      value={formData.location}
                      onChange={handleInputChange}
                      required
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.location ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500"}`}
                    />
                    {formErrors.location && <p className="mt-1 text-xs text-red-600">{formErrors.location}</p>}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Camera Type *")}</label>
                      <select
                        name="camera_type"
                        value={formData.camera_type}
                        onChange={handleInputChange}
                        required
                        className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.camera_type ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500"}`}
                      >
                        {cameraTypes.map(type => (
                          <option key={type} value={type}>{tr(type)}</option>
                        ))}
                      </select>
                      {formErrors.camera_type && <p className="mt-1 text-xs text-red-600">{formErrors.camera_type}</p>}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{tr("IP Address")}</label>
                      <input
                        type="text"
                        name="ip_address"
                        value={formData.ip_address}
                        onChange={handleInputChange}
                        className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.ip_address ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500"}`}
                      />
                      {formErrors.ip_address && <p className="mt-1 text-xs text-red-600">{formErrors.ip_address}</p>}
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Status *")}</label>
                    <select
                      name="status"
                      value={formData.status}
                      onChange={handleInputChange}
                      required
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.status ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500"}`}
                    >
                      {cameraStatuses.map(status => (
                        <option key={status} value={status}>{tr(status)}</option>
                      ))}
                    </select>
                      {formErrors.status && <p className="mt-1 text-xs text-red-600">{formErrors.status}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Notes")}</label>
                    <textarea
                      name="notes"
                      value={formData.notes}
                      onChange={handleInputChange}
                      rows={2}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                </>
              )}

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  {tr("Cancel")}</button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 transition"
                >
                  {tr("Submit")}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
