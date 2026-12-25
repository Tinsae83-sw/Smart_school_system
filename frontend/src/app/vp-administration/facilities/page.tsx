"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { vpAdminApi } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { translateVpAdministrationOperation } from "@/translations/vp-administration-operations";
import { v, validateForm, normalizePhone, type ValidationRules } from "@/lib/validation";
import EthiopianPhoneField from "@/components/EthiopianPhoneField";

type Facility = {
  facility_id: number;
  facility_name: string;
  facility_type: string;
  capacity: number;
  location?: string;
  building?: string;
  floor?: number;
  amenities: string[];
  status: string;
  description?: string;
  contact_person?: string;
  contact_phone?: string;
  operating_hours?: string;
  area_sqft?: number;
  responsible_department?: string;
  notes?: string;
};

type Booking = {
  booking_id: number;
  facility_id: number;
  facility_name: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  purpose: string;
  booked_by: number;
  booked_by_name?: string | null;
  approved_by?: number | null;
  approved_by_name?: string | null;
  status: string;
};

type Maintenance = {
  maintenance_id: number;
  facility_id: number;
  facility_name: string;
  issue_type: string;
  description: string;
  priority: string;
  status: string;
  scheduled_date?: string;
  completed_date?: string;
  reported_by?: number;
  reported_by_name?: string | null;
  assigned_to?: number | null;
  assigned_to_name?: string | null;
  cost?: number;
  notes?: string;
};

export default function FacilitiesPage() {
  const { language } = useLanguage();
  const tr = (value: string) => translateVpAdministrationOperation(value, language);
  const [activeTab, setActiveTab] = useState<"facilities" | "bookings" | "maintenance">("facilities");
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [maintenance, setMaintenance] = useState<Maintenance[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [showMaintenanceModal, setShowMaintenanceModal] = useState(false);
  const [bookingForm, setBookingForm] = useState({ facility_id: "", booking_date: "", start_time: "", end_time: "", purpose: "" });
  const [maintForm, setMaintForm] = useState({ facility_id: "", issue_type: "REPAIR", description: "", priority: "MEDIUM", scheduled_date: "", cost: "", notes: "" });
  const [actionError, setActionError] = useState("");
  const [editingFacility, setEditingFacility] = useState<Facility | null>(null);
  const [formData, setFormData] = useState({
    facility_name: "",
    facility_type: "",
    capacity: "",
    location: "",
    building: "",
    floor: "",
    amenities: "",
    status: "AVAILABLE",
    description: "",
    contact_person: "",
    contact_phone: "",
    operating_hours: "",
    area_sqft: "",
    responsible_department: "",
    notes: "",
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const facilityTypes = ["CLASSROOM", "LAB", "LIBRARY", "HALL", "PLAYGROUND", "TOILET", "OFFICE", "CAFETERIA"];
  const statuses = ["AVAILABLE", "UNDER_MAINTENANCE", "CLOSED"];
  const priorities = ["LOW", "MEDIUM", "HIGH", "URGENT"];
  const maintenanceStatuses = ["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"];
  const bookingStatuses = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"];

  async function fetchData() {
    setLoading(true);
    try {
      const [facRes, bookRes, maintRes] = await Promise.all([
        vpAdminApi.get('/facilities'),
        vpAdminApi.get('/facility-bookings'),
        vpAdminApi.get('/facility-maintenance'),
      ]);

      if (facRes.ok) setFacilities(await facRes.json());
      if (bookRes.ok) setBookings(await bookRes.json());
      if (maintRes.ok) setMaintenance(await maintRes.json());
    } catch (error) {
      console.error("Failed to fetch facilities data:", error);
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const rules: ValidationRules = {
      facility_name: [v.required("Facility name"), v.name("Facility name"), v.noDigits("Facility name"), v.maxLength(120, "Facility name")],
      facility_type: [v.required("Facility type"), v.enum(facilityTypes, "Facility type")],
      capacity: [v.required("Capacity"), v.number({ label: "Capacity", min: 1, integer: true })],
      area_sqft: [v.number({ label: "Area", min: 0 })],
      floor: [v.number({ label: "Floor", min: 0, integer: true })],
      contact_person: [v.name("Contact person")],
      contact_phone: [v.phone("Contact phone")],
      status: [v.required("Status"), v.enum(statuses, "Status")],
    };
    const phoneUnchanged = Boolean(editingFacility && formData.contact_phone === (editingFacility.contact_phone || ""));
    if (phoneUnchanged) delete rules.contact_phone;
    const { isValid, errors } = validateForm(formData, rules);
    if (!isValid) {
      setFormErrors(errors);
      return;
    }
    setFormErrors({});
    try {
      const url = editingFacility 
        ? `/facilities/${editingFacility.facility_id}`
        : '/facilities';
      const method = editingFacility ? "put" : "post";
      
      const payload = {
        ...formData,
        contact_phone: phoneUnchanged
          ? formData.contact_phone
          : formData.contact_phone ? (normalizePhone(formData.contact_phone) || formData.contact_phone) : formData.contact_phone,
        capacity: parseInt(formData.capacity),
        floor: formData.floor ? parseInt(formData.floor) : null,
        area_sqft: formData.area_sqft ? parseFloat(formData.area_sqft) : null,
        amenities: formData.amenities ? formData.amenities.split(",").map(a => a.trim()) : [],
      };

      const res = await vpAdminApi[method](url, payload);

      if (res.ok) {
        closeModal();
        fetchData();
      }
    } catch (error) {
      console.error("Failed to save facility:", error);
    }
  }

  async function handleDelete(facilityId: number) {
    if (!confirm(tr("Are you sure you want to delete this facility?"))) return;
    try {
      const res = await vpAdminApi.delete(`/facilities/${facilityId}`);
      if (res.ok) {
        fetchData();
      }
    } catch (error) {
      console.error("Failed to delete facility:", error);
    }
  }

  async function handleBookingAction(bookingId: number, action: "approve" | "reject") {
    try {
      const res = await vpAdminApi.post(`/facility-bookings/${bookingId}/${action}`, {});
      if (res.ok) {
        fetchData();
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.error || tr("Failed to update booking"));
      }
    } catch (error) {
      console.error(`Failed to ${action} booking:`, error);
      alert(tr("Failed to update booking. Please try again."));
    }
  }

  async function handleCancelBooking(bookingId: number) {
    if (!confirm(tr("Cancel this booking?"))) return;
    try {
      const res = await vpAdminApi.put(`/facility-bookings/${bookingId}`, { status: "CANCELLED" });
      if (res.ok) {
        fetchData();
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.error || tr("Failed to cancel booking"));
      }
    } catch (error) {
      console.error("Failed to cancel booking:", error);
      alert(tr("Failed to cancel booking. Please try again."));
    }
  }

  async function handleCreateBooking(e: React.FormEvent) {
    e.preventDefault();
    setActionError("");
    try {
      const res = await vpAdminApi.post('/facility-bookings', {
        facility_id: parseInt(bookingForm.facility_id),
        booking_date: bookingForm.booking_date,
        start_time: bookingForm.start_time,
        end_time: bookingForm.end_time,
        purpose: bookingForm.purpose,
      });
      if (res.ok) {
        setShowBookingModal(false);
        setBookingForm({ facility_id: "", booking_date: "", start_time: "", end_time: "", purpose: "" });
        fetchData();
      } else {
        const data = await res.json().catch(() => ({}));
        setActionError(data.error || tr("Failed to create booking"));
      }
    } catch (error) {
      console.error("Failed to create booking:", error);
      setActionError(tr("Failed to create booking. Please try again."));
    }
  }

  async function handleCreateMaintenance(e: React.FormEvent) {
    e.preventDefault();
    setActionError("");
    try {
      const res = await vpAdminApi.post('/facility-maintenance', {
        facility_id: parseInt(maintForm.facility_id),
        issue_type: maintForm.issue_type,
        description: maintForm.description,
        priority: maintForm.priority,
        scheduled_date: maintForm.scheduled_date || undefined,
        cost: maintForm.cost ? parseFloat(maintForm.cost) : undefined,
        notes: maintForm.notes || undefined,
      });
      if (res.ok) {
        setShowMaintenanceModal(false);
        setMaintForm({ facility_id: "", issue_type: "REPAIR", description: "", priority: "MEDIUM", scheduled_date: "", cost: "", notes: "" });
        fetchData();
      } else {
        const data = await res.json().catch(() => ({}));
        setActionError(data.error || tr("Failed to create maintenance request"));
      }
    } catch (error) {
      console.error("Failed to create maintenance request:", error);
      setActionError(tr("Failed to create maintenance request. Please try again."));
    }
  }

  async function handleMaintenanceStatus(maintenanceId: number, status: string) {
    try {
      const res = await vpAdminApi.put(`/facility-maintenance/${maintenanceId}`, { status });
      if (res.ok) {
        fetchData();
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.error || tr("Failed to update maintenance request"));
      }
    } catch (error) {
      console.error("Failed to update maintenance request:", error);
      alert(tr("Failed to update maintenance request. Please try again."));
    }
  }

  function openEditModal(facility: Facility) {
    setEditingFacility(facility);
    setFormData({
      facility_name: facility.facility_name,
      facility_type: facility.facility_type,
      capacity: facility.capacity.toString(),
      location: facility.location || "",
      building: facility.building || "",
      floor: facility.floor?.toString() || "",
      amenities: facility.amenities.join(", "),
      status: facility.status,
      description: facility.description || "",
      contact_person: facility.contact_person || "",
      contact_phone: facility.contact_phone || "",
      operating_hours: facility.operating_hours || "",
      area_sqft: facility.area_sqft?.toString() || "",
      responsible_department: facility.responsible_department || "",
      notes: facility.notes || "",
    });
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditingFacility(null);
    setFormErrors({});
    setFormData({
      facility_name: "",
      facility_type: "",
      capacity: "",
      location: "",
      building: "",
      floor: "",
      amenities: "",
      status: "AVAILABLE",
      description: "",
      contact_person: "",
      contact_phone: "",
      operating_hours: "",
      area_sqft: "",
      responsible_department: "",
      notes: "",
    });
  }

  function getStatusColor(status: string) {
    switch (status) {
      case "AVAILABLE": return "bg-emerald-50 text-emerald-700";
      case "UNDER_MAINTENANCE": return "bg-amber-50 text-amber-700";
      case "CLOSED": return "bg-rose-50 text-rose-700";
      case "APPROVED": return "bg-emerald-50 text-emerald-700";
      case "PENDING": return "bg-amber-50 text-amber-700";
      case "REJECTED": return "bg-rose-50 text-rose-700";
      case "CANCELLED": return "bg-gray-50 text-gray-700";
      case "IN_PROGRESS": return "bg-teal-50 text-teal-700";
      case "COMPLETED": return "bg-emerald-50 text-emerald-700";
      default: return "bg-gray-50 text-gray-700";
    }
  }

  function getPriorityColor(priority: string) {
    switch (priority) {
      case "LOW": return "bg-teal-50 text-teal-700";
      case "MEDIUM": return "bg-amber-50 text-amber-700";
      case "HIGH": return "bg-teal-50 text-teal-700";
      case "URGENT": return "bg-rose-50 text-rose-700";
      default: return "bg-gray-50 text-gray-700";
    }
  }

  return (
    <div>
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{tr("Facility Management")}</h1>
          <p className="mt-1 text-sm text-slate-500">{tr("Manage school facilities, bookings, and maintenance")}</p>
        </div>
        {activeTab === "facilities" && (
          <button
            onClick={() => setShowModal(true)}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition w-full sm:w-auto"
          >
            {tr("Add Facility")}</button>
        )}
        {activeTab === "bookings" && (
          <button
            onClick={() => { setActionError(""); setShowBookingModal(true); }}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition w-full sm:w-auto"
          >
            {tr("New Booking")}</button>
        )}
        {activeTab === "maintenance" && (
          <button
            onClick={() => { setActionError(""); setShowMaintenanceModal(true); }}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition w-full sm:w-auto"
          >
            {tr("New Maintenance Request")}</button>
        )}
      </div>

      <div className="mb-6 border-b border-slate-200">
        <nav className="flex gap-6">
          <button
            onClick={() => setActiveTab("facilities")}
            className={`pb-3 text-sm font-medium transition ${
              activeTab === "facilities"
                ? "border-b-2 border-navy-600 text-navy-600"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {tr("Facilities (")}{facilities.length})
          </button>
          <button
            onClick={() => setActiveTab("bookings")}
            className={`pb-3 text-sm font-medium transition ${
              activeTab === "bookings"
                ? "border-b-2 border-navy-600 text-navy-600"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {tr("Bookings (")}{bookings.length})
          </button>
          <button
            onClick={() => setActiveTab("maintenance")}
            className={`pb-3 text-sm font-medium transition ${
              activeTab === "maintenance"
                ? "border-b-2 border-navy-600 text-navy-600"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {tr("Maintenance (")}{maintenance.length})
          </button>
        </nav>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="text-slate-500">{tr("Loading...")}</div>
        </div>
      ) : (
        <>
          {activeTab === "facilities" && (
            <div className="rounded-2xl bg-white shadow-sm border border-slate-200">
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Name")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Type")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Capacity")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Building")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Floor")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Location")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Area")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Contact")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Phone")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Hours")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Dept")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Amenities")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Status")}</th>
                      <th className="px-3 py-2 text-right text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {facilities.map((facility) => (
                      <tr key={facility.facility_id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 text-xs font-medium text-slate-900">{facility.facility_name}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{tr(facility.facility_type.replace(/_/g, " "))}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{facility.capacity}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{facility.building || "-"}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{facility.floor ? `Floor ${facility.floor}` : "-"}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{facility.location || "-"}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{facility.area_sqft ? `${facility.area_sqft} sqft` : "-"}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{facility.contact_person || "-"}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{facility.contact_phone || "-"}</td>
                        <td className="px-3 py-2 text-xs text-slate-600 max-w-[80px] truncate">{facility.operating_hours || "-"}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{facility.responsible_department || "-"}</td>
                        <td className="px-3 py-2 text-xs text-slate-600 max-w-[100px] truncate">{facility.amenities?.join(", ") || "-"}</td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${getStatusColor(facility.status)}`}>
                            {tr(facility.status)}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => openEditModal(facility)}
                              className="rounded bg-teal-50 px-2 py-1 text-[10px] font-medium text-teal-700 hover:bg-teal-100 transition"
                            >
                              {tr("Edit")}</button>
                            <button
                              onClick={() => handleDelete(facility.facility_id)}
                              className="rounded bg-red-50 px-2 py-1 text-[10px] font-medium text-red-700 hover:bg-red-100 transition"
                            >
                              {tr("Delete")}</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {facilities.length === 0 && (
                      <tr>
                        <td colSpan={14} className="px-3 py-12 text-center text-xs text-slate-400">
                          {tr("No facilities found. Click \"Add Facility\" to get started.")}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "bookings" && (
            <div className="rounded-2xl bg-white shadow-sm border border-slate-200">
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Facility")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Date")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Start")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("End")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Purpose")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Booked By")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Approved By")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Status")}</th>
                      <th className="px-3 py-2 text-right text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bookings.map((booking) => (
                      <tr key={booking.booking_id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 text-xs font-medium text-slate-900">{booking.facility_name}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{booking.booking_date}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{booking.start_time}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{booking.end_time}</td>
                        <td className="px-3 py-2 text-xs text-slate-600 max-w-[150px] truncate">{booking.purpose}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{booking.booked_by_name || booking.booked_by}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{booking.approved_by_name || "-"}</td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${getStatusColor(booking.status)}`}>
                            {tr(booking.status)}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right">
                          {booking.status === "PENDING" && (
                            <div className="flex items-center justify-end gap-1">
                              <button
                                onClick={() => handleBookingAction(booking.booking_id, "approve")}
                                className="rounded bg-emerald-50 px-2 py-1 text-[10px] font-medium text-emerald-700 hover:bg-emerald-100 transition"
                              >
                                {tr("Approve")}</button>
                              <button
                                onClick={() => handleBookingAction(booking.booking_id, "reject")}
                                className="rounded bg-red-50 px-2 py-1 text-[10px] font-medium text-red-700 hover:bg-red-100 transition"
                              >
                                {tr("Reject")}</button>
                              <button
                                onClick={() => handleCancelBooking(booking.booking_id)}
                                className="rounded bg-gray-50 px-2 py-1 text-[10px] font-medium text-gray-700 hover:bg-gray-100 transition"
                              >
                                {tr("Cancel")}</button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                    {bookings.length === 0 && (
                      <tr>
                        <td colSpan={9} className="px-3 py-12 text-center text-xs text-slate-400">
                          {tr("No bookings found.")}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "maintenance" && (
            <div className="rounded-2xl bg-white shadow-sm border border-slate-200">
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Facility")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Type")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Description")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Priority")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Reported By")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Assigned To")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Scheduled")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Completed")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Cost")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Notes")}</th>
                      <th className="px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Status")}</th>
                      <th className="px-3 py-2 text-right text-[10px] font-semibold uppercase tracking-wider text-slate-600">{tr("Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {maintenance.map((maint) => (
                      <tr key={maint.maintenance_id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 text-xs font-medium text-slate-900">{maint.facility_name}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{maint.issue_type}</td>
                        <td className="px-3 py-2 text-xs text-slate-600 max-w-[150px] truncate">{maint.description}</td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${getPriorityColor(maint.priority)}`}>
                            {tr(maint.priority)}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-600">{maint.reported_by_name || "-"}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{maint.assigned_to_name || "-"}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{maint.scheduled_date || "-"}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{maint.completed_date || "-"}</td>
                        <td className="px-3 py-2 text-xs text-slate-600">{maint.cost ? `ETB ${maint.cost}` : "-"}</td>
                        <td className="px-3 py-2 text-xs text-slate-600 max-w-[100px] truncate">{maint.notes || "-"}</td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${getStatusColor(maint.status)}`}>
                            {tr(maint.status)}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {maint.status === "PENDING" && (
                              <button
                                onClick={() => handleMaintenanceStatus(maint.maintenance_id, "IN_PROGRESS")}
                                className="rounded bg-teal-50 px-2 py-1 text-[10px] font-medium text-teal-700 hover:bg-teal-100 transition"
                              >
                                {tr("Start")}</button>
                            )}
                            {maint.status === "IN_PROGRESS" && (
                              <button
                                onClick={() => handleMaintenanceStatus(maint.maintenance_id, "COMPLETED")}
                                className="rounded bg-emerald-50 px-2 py-1 text-[10px] font-medium text-emerald-700 hover:bg-emerald-100 transition"
                              >
                                {tr("Complete")}</button>
                            )}
                            {(maint.status === "PENDING" || maint.status === "IN_PROGRESS") && (
                              <button
                                onClick={() => handleMaintenanceStatus(maint.maintenance_id, "CANCELLED")}
                                className="rounded bg-gray-50 px-2 py-1 text-[10px] font-medium text-gray-700 hover:bg-gray-100 transition"
                              >
                                {tr("Cancel")}</button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {maintenance.length === 0 && (
                      <tr>
                        <td colSpan={12} className="px-3 py-12 text-center text-xs text-slate-400">
                          {tr("No maintenance requests found.")}</td>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">
                {tr(editingFacility ? "Edit Facility" : "Add New Facility")}
              </h2>
              <button
                onClick={closeModal}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Basic Information Section */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
                  <svg className="h-4 w-4 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  {tr("Basic Information")}</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Facility Name *")}</label>
                    <input
                      type="text"
                      name="facility_name"
                      value={formData.facility_name}
                      onChange={handleInputChange}
                      required
                      placeholder={tr("e.g., Main Conference Hall")}
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.facility_name ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-emerald-500 focus:ring-emerald-500"}`}
                    />
                    {formErrors.facility_name && <p className="mt-1 text-xs text-red-600">{formErrors.facility_name}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Facility Type *")}</label>
                    <select
                      name="facility_type"
                      value={formData.facility_type}
                      onChange={handleInputChange}
                      required
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.facility_type ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-emerald-500 focus:ring-emerald-500"}`}
                    >
                      <option value="">{tr("Select type")}</option>
                      {facilityTypes.map(type => (
                        <option key={type} value={type}>{tr(type.replace(/_/g, " "))}</option>
                      ))}
                    </select>
                    {formErrors.facility_type && <p className="mt-1 text-xs text-red-600">{formErrors.facility_type}</p>}
                  </div>
                </div>
              </div>

              {/* Capacity & Location Section */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
                  <svg className="h-4 w-4 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  {tr("Capacity & Location")}</h3>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Capacity *")}</label>
                    <input
                      type="number"
                      name="capacity"
                      value={formData.capacity}
                      onChange={handleInputChange}
                      required
                      min="1"
                      placeholder="50"
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.capacity ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-emerald-500 focus:ring-emerald-500"}`}
                    />
                    {formErrors.capacity && <p className="mt-1 text-xs text-red-600">{formErrors.capacity}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Area (sq ft)")}</label>
                    <input
                      type="number"
                      name="area_sqft"
                      value={formData.area_sqft}
                      onChange={handleInputChange}
                      step="0.01"
                      placeholder="500"
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.area_sqft ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-emerald-500 focus:ring-emerald-500"}`}
                    />
                    {formErrors.area_sqft && <p className="mt-1 text-xs text-red-600">{formErrors.area_sqft}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Status *")}</label>
                    <select
                      name="status"
                      value={formData.status}
                      onChange={handleInputChange}
                      required
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.status ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-emerald-500 focus:ring-emerald-500"}`}
                    >
                      {statuses.map(status => (
                        <option key={status} value={status}>{tr(status.replace(/_/g, " "))}</option>
                      ))}
                    </select>
                    {formErrors.status && <p className="mt-1 text-xs text-red-600">{formErrors.status}</p>}
                  </div>
                </div>
              </div>

              {/* Building Details Section */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
                  <svg className="h-4 w-4 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                  </svg>
                  {tr("Building Details")}</h3>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Building")}</label>
                    <input
                      type="text"
                      name="building"
                      value={formData.building}
                      onChange={handleInputChange}
                      placeholder={tr("e.g., Building A")}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Floor")}</label>
                    <input
                      type="number"
                      name="floor"
                      value={formData.floor}
                      onChange={handleInputChange}
                      placeholder="1"
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.floor ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-emerald-500 focus:ring-emerald-500"}`}
                    />
                    {formErrors.floor && <p className="mt-1 text-xs text-red-600">{formErrors.floor}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Location")}</label>
                    <input
                      type="text"
                      name="location"
                      value={formData.location}
                      onChange={handleInputChange}
                      placeholder={tr("e.g., North Wing")}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              </div>

              {/* Contact Information Section */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
                  <svg className="h-4 w-4 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                  </svg>
                  {tr("Contact Information")}</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Contact Person")}</label>
                    <input
                      type="text"
                      name="contact_person"
                      value={formData.contact_person}
                      onChange={handleInputChange}
                      placeholder={tr("e.g., John Smith")}
                      className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${formErrors.contact_person ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-slate-300 focus:border-emerald-500 focus:ring-emerald-500"}`}
                    />
                    {formErrors.contact_person && <p className="mt-1 text-xs text-red-600">{formErrors.contact_person}</p>}
                  </div>
                  <div>
                    <EthiopianPhoneField id="facility-contact-phone" label={tr("Contact Phone")} value={formData.contact_phone || ""} onChange={(contact_phone) => setFormData(prev => ({ ...prev, contact_phone }))} error={Boolean(formErrors.contact_phone)} />
                    {formErrors.contact_phone && <p className="mt-1 text-xs text-red-600">{formErrors.contact_phone}</p>}
                  </div>
                </div>
              </div>

              {/* Operating Details Section */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
                  <svg className="h-4 w-4 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  {tr("Operating Details")}</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Operating Hours")}</label>
                    <input
                      type="text"
                      name="operating_hours"
                      value={formData.operating_hours}
                      onChange={handleInputChange}
                      placeholder={tr("e.g., 8:00 AM - 6:00 PM")}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Responsible Department")}</label>
                    <input
                      type="text"
                      name="responsible_department"
                      value={formData.responsible_department}
                      onChange={handleInputChange}
                      placeholder={tr("e.g., Administration")}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              </div>

              {/* Amenities Section */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
                  <svg className="h-4 w-4 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 9V7a2 2 0 012-2h10a2 2 0 012 2v2M5 9v10a2 2 0 002 2h10a2 2 0 002-2V9M5 9h14" />
                  </svg>
                  {tr("Amenities")}</h3>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Amenities (comma-separated)")}</label>
                  <textarea
                    name="amenities"
                    value={formData.amenities}
                    onChange={handleInputChange}
                    rows={2}
                    placeholder={tr("e.g., Projector, Whiteboard, AC, WiFi")}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Description Section */}
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
                  <svg className="h-4 w-4 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  {tr("Description & Notes")}</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Description")}</label>
                    <textarea
                      name="description"
                      value={formData.description}
                      onChange={handleInputChange}
                      rows={3}
                      placeholder={tr("Provide a detailed description of the facility...")}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Additional Notes")}</label>
                    <textarea
                      name="notes"
                      value={formData.notes}
                      onChange={handleInputChange}
                      rows={2}
                      placeholder={tr("Any additional information or special instructions...")}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  {tr("Cancel")}</button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition"
                >
                  {tr(editingFacility ? "Update Facility" : "Add Facility")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showBookingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">{tr("New Facility Booking")}</h2>
              <button
                onClick={() => setShowBookingModal(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {actionError && (
              <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{actionError}</div>
            )}

            <form onSubmit={handleCreateBooking} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Facility *")}</label>
                <select
                  value={bookingForm.facility_id}
                  onChange={(e) => setBookingForm(prev => ({ ...prev, facility_id: e.target.value }))}
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                >
                  <option value="">{tr("Select facility")}</option>
                  {facilities.filter(f => f.status === "AVAILABLE").map(f => (
                    <option key={f.facility_id} value={f.facility_id}>{f.facility_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Booking Date *")}</label>
                <input
                  type="date"
                  value={bookingForm.booking_date}
                  onChange={(e) => setBookingForm(prev => ({ ...prev, booking_date: e.target.value }))}
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Start Time *")}</label>
                  <input
                    type="time"
                    value={bookingForm.start_time}
                    onChange={(e) => setBookingForm(prev => ({ ...prev, start_time: e.target.value }))}
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">{tr("End Time *")}</label>
                  <input
                    type="time"
                    value={bookingForm.end_time}
                    onChange={(e) => setBookingForm(prev => ({ ...prev, end_time: e.target.value }))}
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Purpose *")}</label>
                <textarea
                  value={bookingForm.purpose}
                  onChange={(e) => setBookingForm(prev => ({ ...prev, purpose: e.target.value }))}
                  required
                  rows={3}
                  placeholder={tr("Describe the purpose of the booking...")}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBookingModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  {tr("Cancel")}</button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition"
                >
                  {tr("Create Booking")}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showMaintenanceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">{tr("New Maintenance Request")}</h2>
              <button
                onClick={() => setShowMaintenanceModal(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {actionError && (
              <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{actionError}</div>
            )}

            <form onSubmit={handleCreateMaintenance} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Facility *")}</label>
                <select
                  value={maintForm.facility_id}
                  onChange={(e) => setMaintForm(prev => ({ ...prev, facility_id: e.target.value }))}
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                >
                  <option value="">{tr("Select facility")}</option>
                  {facilities.map(f => (
                    <option key={f.facility_id} value={f.facility_id}>{f.facility_name}</option>
                  ))}
                </select>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Issue Type *")}</label>
                  <select
                    value={maintForm.issue_type}
                    onChange={(e) => setMaintForm(prev => ({ ...prev, issue_type: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    {["REPAIR", "CLEANING", "RENOVATION", "SAFETY"].map(t => (
                      <option key={t} value={t}>{tr(t)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Priority")}</label>
                  <select
                    value={maintForm.priority}
                    onChange={(e) => setMaintForm(prev => ({ ...prev, priority: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    {priorities.map(p => (
                      <option key={p} value={p}>{tr(p)}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Description *")}</label>
                <textarea
                  value={maintForm.description}
                  onChange={(e) => setMaintForm(prev => ({ ...prev, description: e.target.value }))}
                  required
                  rows={3}
                  placeholder={tr("Describe the issue or maintenance needed...")}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Scheduled Date")}</label>
                  <input
                    type="date"
                    value={maintForm.scheduled_date}
                    onChange={(e) => setMaintForm(prev => ({ ...prev, scheduled_date: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Estimated Cost")}</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={maintForm.cost}
                    onChange={(e) => setMaintForm(prev => ({ ...prev, cost: e.target.value }))}
                    placeholder="0.00"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{tr("Notes")}</label>
                <input
                  type="text"
                  value={maintForm.notes}
                  onChange={(e) => setMaintForm(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder={tr("Optional notes")}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowMaintenanceModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  {tr("Cancel")}</button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition"
                >
                  {tr("Create Request")}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
