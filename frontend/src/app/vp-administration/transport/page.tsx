"use client";

import React, { useEffect, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { vpAdministrationTransportTranslations } from "@/translations/vp-administration-transport";
import { VP_ADMINISTRATION_API_BASE } from "@/lib/api";
import { v, validateForm, validateField, type Validator } from "@/lib/validation";

const API_BASE = VP_ADMINISTRATION_API_BASE;

type Vehicle = {
  vehicle_id: number;
  vehicle_name: string;
  vehicle_type: string;
  license_plate: string;
  capacity: number;
  model?: string;
  year?: number;
  fuel_type?: string;
  status: string;
  current_location?: string;
  notes?: string;
};

type VehicleMaintenance = {
  maintenance_id: number;
  vehicle_id: number;
  vehicle_name: string;
  maintenance_type: string;
  description: string;
  scheduled_date: string;
  completed_date?: string;
  cost?: number;
  status: string;
  performed_by?: string;
};

type DriverAssignment = {
  assignment_id: number;
  vehicle_id: number;
  vehicle_name: string;
  driver_id: number;
  driver_name: string;
  assigned_date: string;
  shift: string;
  route?: string;
  status: string;
};

type TransportSchedule = {
  schedule_id: number;
  vehicle_id: number;
  vehicle_name: string;
  route: string;
  departure_time: string;
  arrival_time: string;
  days_of_week: string[];
  purpose: string;
  status: string;
};

export default function TransportPage() {
  const { language } = useLanguage();
  const t = vpAdministrationTransportTranslations[language];
  const [activeTab, setActiveTab] = useState<"vehicles" | "maintenance" | "assignments" | "schedules">("vehicles");
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [maintenance, setMaintenance] = useState<VehicleMaintenance[]>([]);
  const [assignments, setAssignments] = useState<DriverAssignment[]>([]);
  const [schedules, setSchedules] = useState<TransportSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState<"vehicle" | "maintenance" | "assignment" | "schedule">("vehicle");
  const [formData, setFormData] = useState({
    vehicle_name: "",
    vehicle_type: "BUS",
    license_plate: "",
    capacity: "",
    model: "",
    year: "",
    fuel_type: "DIESEL",
    status: "AVAILABLE",
    current_location: "",
    notes: "",
    maintenance_type: "ROUTINE",
    description: "",
    scheduled_date: "",
    cost: "",
    driver_id: "",
    shift: "MORNING",
    route: "",
    departure_time: "",
    arrival_time: "",
    days_of_week: "",
    purpose: "",
    vehicle_id: "",
  });

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");

  const vehicleTypes = ["BUS", "VAN", "CAR", "TRUCK", "MINIBUS"];
  const fuelTypes = ["DIESEL", "PETROL", "ELECTRIC", "HYBRID"];
  const vehicleStatuses = ["AVAILABLE", "IN_USE", "MAINTENANCE", "OUT_OF_SERVICE"];
  const maintenanceTypes = ["ROUTINE", "REPAIR", "INSPECTION", "EMERGENCY"];
  const maintenanceStatuses = ["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"];
  const shifts = ["MORNING", "AFTERNOON", "NIGHT", "FULL_DAY"];
  const scheduleStatuses = ["ACTIVE", "SUSPENDED", "CANCELLED"];

  const vehicleValidators: Record<string, Validator[]> = {
    vehicle_name: [v.required("Vehicle name"), v.minLength(2, "Vehicle name"), v.maxLength(120, "Vehicle name")],
    vehicle_type: [v.enum(vehicleTypes, "Vehicle type")],
    license_plate: [v.required("License plate"), v.minLength(2, "License plate"), v.maxLength(20, "License plate")],
    capacity: [v.number({ label: "Capacity", min: 1, max: 200, integer: true, required: true })],
    model: [v.maxLength(80, "Model")],
    year: [v.number({ label: "Year", min: 1980, max: 2100, integer: true })],
    fuel_type: [v.enum(fuelTypes, "Fuel type")],
    status: [v.enum(vehicleStatuses, "Status")],
    current_location: [v.maxLength(120, "Location")],
    notes: [v.maxLength(1000, "Notes")],
  };

  const maintenanceValidators: Record<string, Validator[]> = {
    vehicle_id: [v.required("Vehicle"), v.number({ label: "Vehicle", min: 1, integer: true })],
    maintenance_type: [v.enum(maintenanceTypes, "Maintenance type")],
    description: [v.required("Description"), v.minLength(5, "Description"), v.maxLength(1000, "Description")],
    scheduled_date: [v.required("Scheduled date"), v.date("Scheduled date")],
    cost: [v.number({ label: "Cost", min: 0 })],
  };

  const assignmentValidators: Record<string, Validator[]> = {
    vehicle_id: [v.required("Vehicle"), v.number({ label: "Vehicle", min: 1, integer: true })],
    driver_id: [v.required("Driver ID"), v.number({ label: "Driver ID", min: 1, integer: true })],
    shift: [v.enum(shifts, "Shift")],
    route: [v.maxLength(150, "Route")],
  };

  const scheduleValidators: Record<string, Validator[]> = {
    vehicle_id: [v.required("Vehicle"), v.number({ label: "Vehicle", min: 1, integer: true })],
    route: [v.required("Route"), v.minLength(2, "Route"), v.maxLength(150, "Route")],
    departure_time: [v.required("Departure time"), v.pattern(/^\d{2}:\d{2}$/, "Departure time must be in HH:MM format.")],
    arrival_time: [
      v.required("Arrival time"),
      v.pattern(/^\d{2}:\d{2}$/, "Arrival time must be in HH:MM format."),
      (value, values) => {
        const dep = String(values.departure_time ?? "");
        const arr = String(value ?? "");
        if (dep && arr && /^\d{2}:\d{2}$/.test(dep) && /^\d{2}:\d{2}$/.test(arr) && arr <= dep) {
          return "Arrival time must be after departure time.";
        }
        return null;
      },
    ],
    days_of_week: [v.required("Days of week"), v.minLength(2, "Days of week"), v.maxLength(100, "Days of week")],
    purpose: [v.required("Purpose"), v.minLength(2, "Purpose"), v.maxLength(300, "Purpose")],
  };

  function validatorsFor(type: string): Record<string, Validator[]> {
    if (type === "vehicle") return vehicleValidators;
    if (type === "maintenance") return maintenanceValidators;
    if (type === "assignment") return assignmentValidators;
    return scheduleValidators;
  }

  function handleFieldBlur(name: string) {
    const validators = validatorsFor(modalType)[name];
    if (!validators) return;
    const message = validateField(formData[name as keyof typeof formData], validators, formData as unknown as Record<string, unknown>);
    setFieldErrors(prev => {
      const next = { ...prev };
      if (message) next[name] = message;
      else delete next[name];
      return next;
    });
  }

  function translateValue(value: string | null | undefined) {
    if (typeof value !== "string" || value.length === 0) return "-";

    const labels: Record<string, string> = {
      BUS: t.bus,
      VAN: t.van,
      CAR: t.car,
      TRUCK: t.truck,
      MINIBUS: t.minibus,
      DIESEL: t.diesel,
      PETROL: t.petrol,
      ELECTRIC: t.electric,
      HYBRID: t.hybrid,
      AVAILABLE: t.available,
      IN_USE: t.inUse,
      MAINTENANCE: t.maintenance,
      OUT_OF_SERVICE: t.outOfService,
      ROUTINE: t.routine,
      REPAIR: t.repair,
      INSPECTION: t.inspection,
      EMERGENCY: t.emergency,
      SCHEDULED: t.scheduledStatus,
      IN_PROGRESS: t.inProgress,
      COMPLETED: t.completed,
      CANCELLED: t.cancelled,
      MORNING: t.morning,
      AFTERNOON: t.afternoon,
      NIGHT: t.night,
      FULL_DAY: t.fullDay,
      ACTIVE: t.active,
      SUSPENDED: t.suspended,
      Monday: t.monday,
      Tuesday: t.tuesday,
      Wednesday: t.wednesday,
      Thursday: t.thursday,
      Friday: t.friday,
      Saturday: t.saturday,
      Sunday: t.sunday,
    };
    return labels[value] ?? value.replace(/_/g, " ");
  }

  async function fetchData() {
    setLoading(true);
    try {
      const [vehRes, maintRes, assignRes, schedRes] = await Promise.all([
        fetch(`${API_BASE}/vehicles`),
        fetch(`${API_BASE}/vehicle-maintenance`),
        fetch(`${API_BASE}/driver-assignments`),
        fetch(`${API_BASE}/transport-schedules`),
      ]);

      if (vehRes.ok) setVehicles(await vehRes.json());
      if (maintRes.ok) setMaintenance(await maintRes.json());
      if (assignRes.ok) setAssignments(await assignRes.json());
      if (schedRes.ok) setSchedules(await schedRes.json());
    } catch (error) {
      console.error("Failed to fetch transport data:", error);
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
    setFieldErrors(prev => {
      if (!(name in prev)) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }

  function openModal(type: "vehicle" | "maintenance" | "assignment" | "schedule") {
    setModalType(type);
    setFormData({
      vehicle_name: "",
      vehicle_type: "BUS",
      license_plate: "",
      capacity: "",
      model: "",
      year: "",
      fuel_type: "DIESEL",
      status: "AVAILABLE",
      current_location: "",
      notes: "",
      maintenance_type: "ROUTINE",
      description: "",
      scheduled_date: "",
      cost: "",
      driver_id: "",
      shift: "MORNING",
      route: "",
      departure_time: "",
      arrival_time: "",
      days_of_week: "",
      purpose: "",
      vehicle_id: "",
    });
    setFieldErrors({});
    setFormError("");
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    const validation = validateForm(formData as unknown as Record<string, unknown>, validatorsFor(modalType));
    setFieldErrors(validation.errors);
    if (!validation.isValid) {
      setFormError(Object.values(validation.errors)[0]);
      return;
    }
    try {
      let url = "";
      let payload = {};

      if (modalType === "vehicle") {
        url = `${API_BASE}/vehicles`;
        payload = {
          vehicle_name: formData.vehicle_name,
          vehicle_type: formData.vehicle_type,
          license_plate: formData.license_plate,
          capacity: parseInt(formData.capacity),
          model: formData.model || null,
          year: formData.year ? parseInt(formData.year) : null,
          fuel_type: formData.fuel_type,
          status: formData.status,
          current_location: formData.current_location || null,
          notes: formData.notes || null,
        };
      } else if (modalType === "maintenance") {
        url = `${API_BASE}/vehicle-maintenance`;
        payload = {
          vehicle_id: parseInt(formData.vehicle_id),
          maintenance_type: formData.maintenance_type,
          description: formData.description,
          scheduled_date: formData.scheduled_date,
          cost: formData.cost ? parseFloat(formData.cost) : null,
        };
      } else if (modalType === "assignment") {
        url = `${API_BASE}/driver-assignments`;
        payload = {
          vehicle_id: parseInt(formData.vehicle_id),
          driver_id: parseInt(formData.driver_id),
          shift: formData.shift,
          route: formData.route || null,
        };
      } else if (modalType === "schedule") {
        url = `${API_BASE}/transport-schedules`;
        payload = {
          vehicle_id: parseInt(formData.vehicle_id),
          route: formData.route,
          departure_time: formData.departure_time,
          arrival_time: formData.arrival_time,
          days_of_week: formData.days_of_week.split(",").map(d => d.trim()),
          purpose: formData.purpose,
        };
      }

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setShowModal(false);
        setFieldErrors({});
        fetchData();
      } else {
        const err = await res.json().catch(() => ({}));
        setFormError(err.error || "Failed to submit. Please check the details.");
      }
    } catch (error) {
      console.error("Failed to submit:", error);
      setFormError("Failed to submit. Please try again.");
    }
  }

  function getStatusColor(status: string) {
    switch (status) {
      case "AVAILABLE": return "bg-orange-50 text-orange-700";
      case "IN_USE": return "bg-blue-50 text-blue-700";
      case "MAINTENANCE": return "bg-amber-50 text-amber-700";
      case "OUT_OF_SERVICE": return "bg-rose-50 text-rose-700";
      case "SCHEDULED": return "bg-blue-50 text-blue-700";
      case "IN_PROGRESS": return "bg-amber-50 text-amber-700";
      case "COMPLETED": return "bg-orange-50 text-orange-700";
      case "CANCELLED": return "bg-rose-50 text-rose-700";
      case "ACTIVE": return "bg-orange-50 text-orange-700";
      case "SUSPENDED": return "bg-amber-50 text-amber-700";
      default: return "bg-gray-50 text-gray-700";
    }
  }

  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{t.subtitle}</p>
        </div>
      </div>

      <div className="mb-6 border-b border-slate-200">
        <nav className="flex gap-6">
          <button
            onClick={() => setActiveTab("vehicles")}
            className={`pb-3 text-sm font-medium transition ${
              activeTab === "vehicles"
                ? "border-b-2 border-purple-600 text-purple-600"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {t.vehicles} ({vehicles.length})
          </button>
          <button
            onClick={() => setActiveTab("maintenance")}
            className={`pb-3 text-sm font-medium transition ${
              activeTab === "maintenance"
                ? "border-b-2 border-purple-600 text-purple-600"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {t.maintenance} ({maintenance.length})
          </button>
          <button
            onClick={() => setActiveTab("assignments")}
            className={`pb-3 text-sm font-medium transition ${
              activeTab === "assignments"
                ? "border-b-2 border-purple-600 text-purple-600"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {t.driverAssignments} ({assignments.length})
          </button>
          <button
            onClick={() => setActiveTab("schedules")}
            className={`pb-3 text-sm font-medium transition ${
              activeTab === "schedules"
                ? "border-b-2 border-purple-600 text-purple-600"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {t.schedules} ({schedules.length})
          </button>
        </nav>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="text-slate-500">{t.loading}</div>
        </div>
      ) : (
        <>
          {activeTab === "vehicles" && (
            <div className="rounded-2xl bg-white shadow-sm border border-slate-200">
              <div className="flex items-center justify-between p-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-700">{t.vehicleFleet}</h3>
                <button
                  onClick={() => openModal("vehicle")}
                  className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 transition"
                >
                  {t.addVehicle}
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.name}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.type}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.licensePlate}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.capacity}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.location}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.status}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {vehicles.map((vehicle) => (
                      <tr key={vehicle.vehicle_id} className="hover:bg-slate-50">
                        <td className="px-6 py-3 text-sm font-medium text-slate-900">{vehicle.vehicle_name}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{translateValue(vehicle.vehicle_type)}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{vehicle.license_plate}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{vehicle.capacity} {t.seats}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{vehicle.current_location || "-"}</td>
                        <td className="px-6 py-3">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${getStatusColor(vehicle.status)}`}>
                            {translateValue(vehicle.status)}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {vehicles.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-6 py-12 text-center text-sm text-slate-400">
                          {t.noVehicles}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "maintenance" && (
            <div className="rounded-2xl bg-white shadow-sm border border-slate-200">
              <div className="flex items-center justify-between p-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-700">{t.maintenanceRecords}</h3>
                <button
                  onClick={() => openModal("maintenance")}
                  className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 transition"
                >
                  {t.scheduleMaintenance}
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.vehicle}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.type}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.description}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.scheduled}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.cost}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.status}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {maintenance.map((maint) => (
                      <tr key={maint.maintenance_id} className="hover:bg-slate-50">
                        <td className="px-6 py-3 text-sm font-medium text-slate-900">{maint.vehicle_name}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{translateValue(maint.maintenance_type)}</td>
                        <td className="px-6 py-3 text-sm text-slate-600 max-w-xs truncate">{maint.description}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{maint.scheduled_date}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{maint.cost ? `ETB ${maint.cost}` : "-"}</td>
                        <td className="px-6 py-3">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${getStatusColor(maint.status)}`}>
                            {translateValue(maint.status)}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {maintenance.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-6 py-12 text-center text-sm text-slate-400">
                          {t.noMaintenance}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "assignments" && (
            <div className="rounded-2xl bg-white shadow-sm border border-slate-200">
              <div className="flex items-center justify-between p-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-700">{t.driverAssignments}</h3>
                <button
                  onClick={() => openModal("assignment")}
                  className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 transition"
                >
                  {t.assignDriver}
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.driver}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.vehicle}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.shift}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.route}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.assignedDate}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.status}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {assignments.map((assignment) => (
                      <tr key={assignment.assignment_id} className="hover:bg-slate-50">
                        <td className="px-6 py-3 text-sm font-medium text-slate-900">{assignment.driver_name}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{assignment.vehicle_name}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{translateValue(assignment.shift)}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{assignment.route || "-"}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{assignment.assigned_date}</td>
                        <td className="px-6 py-3">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${getStatusColor(assignment.status)}`}>
                            {translateValue(assignment.status)}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {assignments.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-6 py-12 text-center text-sm text-slate-400">
                          {t.noAssignments}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "schedules" && (
            <div className="rounded-2xl bg-white shadow-sm border border-slate-200">
              <div className="flex items-center justify-between p-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-700">{t.transportSchedules}</h3>
                <button
                  onClick={() => openModal("schedule")}
                  className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 transition"
                >
                  {t.addSchedule}
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.vehicle}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.route}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.departure}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.arrival}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.days}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.purpose}</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">{t.status}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {schedules.map((schedule) => (
                      <tr key={schedule.schedule_id} className="hover:bg-slate-50">
                        <td className="px-6 py-3 text-sm font-medium text-slate-900">{schedule.vehicle_name}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{schedule.route}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{schedule.departure_time}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{schedule.arrival_time}</td>
                        <td className="px-6 py-3 text-sm text-slate-600">{(schedule.days_of_week ?? []).map(translateValue).join(", ") || "-"}</td>
                        <td className="px-6 py-3 text-sm text-slate-600 max-w-xs truncate">{schedule.purpose}</td>
                        <td className="px-6 py-3">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${getStatusColor(schedule.status)}`}>
                            {translateValue(schedule.status)}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {schedules.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-6 py-12 text-center text-sm text-slate-400">
                          {t.noSchedules}
                        </td>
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
                {modalType === "vehicle" && t.addVehicleModal}
                {modalType === "maintenance" && t.scheduleMaintenanceModal}
                {modalType === "assignment" && t.assignDriverModal}
                {modalType === "schedule" && t.addScheduleModal}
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

            <form
              onSubmit={handleSubmit}
              onBlur={(e) => {
                const name = (e.target as unknown as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).name;
                if (name) handleFieldBlur(name);
              }}
              className="space-y-4"
            >
              {formError && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">{formError}</div>
              )}
              {modalType === "vehicle" && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{t.vehicleNameRequired}</label>
                      <input
                        type="text"
                        name="vehicle_name"
                        value={formData.vehicle_name}
                        onChange={handleInputChange}
                        required
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                          {fieldErrors.vehicle_name && <p className="mt-1 text-xs text-rose-600">{fieldErrors.vehicle_name}</p>}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{t.vehicleTypeRequired}</label>
                      <select
                        name="vehicle_type"
                        value={formData.vehicle_type}
                        onChange={handleInputChange}
                        required
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      >
                        {vehicleTypes.map(type => (
                          <option key={type} value={type}>{translateValue(type)}</option>
                        ))}
                      </select>
                          {fieldErrors.vehicle_type && <p className="mt-1 text-xs text-rose-600">{fieldErrors.vehicle_type}</p>}
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{t.licensePlateRequired}</label>
                      <input
                        type="text"
                        name="license_plate"
                        value={formData.license_plate}
                        onChange={handleInputChange}
                        required
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                          {fieldErrors.license_plate && <p className="mt-1 text-xs text-rose-600">{fieldErrors.license_plate}</p>}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{t.capacityRequired}</label>
                      <input
                        type="number"
                        name="capacity"
                        value={formData.capacity}
                        onChange={handleInputChange}
                        required
                        min="1"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                          {fieldErrors.capacity && <p className="mt-1 text-xs text-rose-600">{fieldErrors.capacity}</p>}
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{t.model}</label>
                      <input
                        type="text"
                        name="model"
                        value={formData.model}
                        onChange={handleInputChange}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                          {fieldErrors.model && <p className="mt-1 text-xs text-rose-600">{fieldErrors.model}</p>}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{t.year}</label>
                      <input
                        type="number"
                        name="year"
                        value={formData.year}
                        onChange={handleInputChange}
                        min="1900"
                        max="2100"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                          {fieldErrors.year && <p className="mt-1 text-xs text-rose-600">{fieldErrors.year}</p>}
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{t.fuelTypeRequired}</label>
                      <select
                        name="fuel_type"
                        value={formData.fuel_type}
                        onChange={handleInputChange}
                        required
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      >
                        {fuelTypes.map(type => (
                          <option key={type} value={type}>{translateValue(type)}</option>
                        ))}
                      </select>
                          {fieldErrors.fuel_type && <p className="mt-1 text-xs text-rose-600">{fieldErrors.fuel_type}</p>}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{t.statusRequired}</label>
                      <select
                        name="status"
                        value={formData.status}
                        onChange={handleInputChange}
                        required
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      >
                        {vehicleStatuses.map(status => (
                          <option key={status} value={status}>{translateValue(status)}</option>
                        ))}
                      </select>
                          {fieldErrors.status && <p className="mt-1 text-xs text-rose-600">{fieldErrors.status}</p>}
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{t.currentLocation}</label>
                    <input
                      type="text"
                      name="current_location"
                      value={formData.current_location}
                      onChange={handleInputChange}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    />
                        {fieldErrors.current_location && <p className="mt-1 text-xs text-rose-600">{fieldErrors.current_location}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{t.notes}</label>
                    <textarea
                      name="notes"
                      value={formData.notes}
                      onChange={handleInputChange}
                      rows={2}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    />
                        {fieldErrors.notes && <p className="mt-1 text-xs text-rose-600">{fieldErrors.notes}</p>}
                  </div>
                </>
              )}

              {modalType === "maintenance" && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{t.vehicle} *</label>
                    <select
                      name="vehicle_id"
                      value={formData.vehicle_id}
                      onChange={handleInputChange}
                      required
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    >
                      <option value="">{t.selectVehicle}</option>
                      {vehicles.map(v => (
                        <option key={v.vehicle_id} value={v.vehicle_id}>{v.vehicle_name}</option>
                      ))}
                    </select>
                        {fieldErrors.vehicle_id && <p className="mt-1 text-xs text-rose-600">{fieldErrors.vehicle_id}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{t.maintenanceTypeRequired}</label>
                    <select
                      name="maintenance_type"
                      value={formData.maintenance_type}
                      onChange={handleInputChange}
                      required
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    >
                      {maintenanceTypes.map(type => (
                        <option key={type} value={type}>{translateValue(type)}</option>
                      ))}
                    </select>
                        {fieldErrors.maintenance_type && <p className="mt-1 text-xs text-rose-600">{fieldErrors.maintenance_type}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{t.descriptionRequired}</label>
                    <textarea
                      name="description"
                      value={formData.description}
                      onChange={handleInputChange}
                      required
                      rows={3}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    />
                        {fieldErrors.description && <p className="mt-1 text-xs text-rose-600">{fieldErrors.description}</p>}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{t.scheduledDateRequired}</label>
                      <input
                        type="date"
                        name="scheduled_date"
                        value={formData.scheduled_date}
                        onChange={handleInputChange}
                        required
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                          {fieldErrors.scheduled_date && <p className="mt-1 text-xs text-rose-600">{fieldErrors.scheduled_date}</p>}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{t.estimatedCost}</label>
                      <input
                        type="number"
                        name="cost"
                        value={formData.cost}
                        onChange={handleInputChange}
                        step="0.01"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                          {fieldErrors.cost && <p className="mt-1 text-xs text-rose-600">{fieldErrors.cost}</p>}
                    </div>
                  </div>
                </>
              )}

              {modalType === "assignment" && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{t.vehicle} *</label>
                    <select
                      name="vehicle_id"
                      value={formData.vehicle_id}
                      onChange={handleInputChange}
                      required
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    >
                      <option value="">{t.selectVehicle}</option>
                      {vehicles.map(v => (
                        <option key={v.vehicle_id} value={v.vehicle_id}>{v.vehicle_name}</option>
                      ))}
                    </select>
                        {fieldErrors.vehicle_id && <p className="mt-1 text-xs text-rose-600">{fieldErrors.vehicle_id}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{t.driverIdRequired}</label>
                    <input
                      type="number"
                      name="driver_id"
                      value={formData.driver_id}
                      onChange={handleInputChange}
                      required
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    />
                        {fieldErrors.driver_id && <p className="mt-1 text-xs text-rose-600">{fieldErrors.driver_id}</p>}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{t.shiftRequired}</label>
                      <select
                        name="shift"
                        value={formData.shift}
                        onChange={handleInputChange}
                        required
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      >
                        {shifts.map(shift => (
                          <option key={shift} value={shift}>{translateValue(shift)}</option>
                        ))}
                      </select>
                          {fieldErrors.shift && <p className="mt-1 text-xs text-rose-600">{fieldErrors.shift}</p>}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{t.route}</label>
                      <input
                        type="text"
                        name="route"
                        value={formData.route}
                        onChange={handleInputChange}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                          {fieldErrors.route && <p className="mt-1 text-xs text-rose-600">{fieldErrors.route}</p>}
                    </div>
                  </div>
                </>
              )}

              {modalType === "schedule" && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{t.vehicle} *</label>
                    <select
                      name="vehicle_id"
                      value={formData.vehicle_id}
                      onChange={handleInputChange}
                      required
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    >
                      <option value="">{t.selectVehicle}</option>
                      {vehicles.map(v => (
                        <option key={v.vehicle_id} value={v.vehicle_id}>{v.vehicle_name}</option>
                      ))}
                    </select>
                        {fieldErrors.vehicle_id && <p className="mt-1 text-xs text-rose-600">{fieldErrors.vehicle_id}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{t.routeRequired}</label>
                    <input
                      type="text"
                      name="route"
                      value={formData.route}
                      onChange={handleInputChange}
                      required
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    />
                        {fieldErrors.route && <p className="mt-1 text-xs text-rose-600">{fieldErrors.route}</p>}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{t.departureTimeRequired}</label>
                      <input
                        type="time"
                        name="departure_time"
                        value={formData.departure_time}
                        onChange={handleInputChange}
                        required
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                          {fieldErrors.departure_time && <p className="mt-1 text-xs text-rose-600">{fieldErrors.departure_time}</p>}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">{t.arrivalTimeRequired}</label>
                      <input
                        type="time"
                        name="arrival_time"
                        value={formData.arrival_time}
                        onChange={handleInputChange}
                        required
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                          {fieldErrors.arrival_time && <p className="mt-1 text-xs text-rose-600">{fieldErrors.arrival_time}</p>}
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{t.daysOfWeekRequired}</label>
                    <input
                      type="text"
                      name="days_of_week"
                      value={formData.days_of_week}
                      onChange={handleInputChange}
                      required
                      placeholder={t.daysPlaceholder}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    />
                        {fieldErrors.days_of_week && <p className="mt-1 text-xs text-rose-600">{fieldErrors.days_of_week}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">{t.purposeRequired}</label>
                    <textarea
                      name="purpose"
                      value={formData.purpose}
                      onChange={handleInputChange}
                      required
                      rows={2}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                    />
                        {fieldErrors.purpose && <p className="mt-1 text-xs text-rose-600">{fieldErrors.purpose}</p>}
                  </div>
                </>
              )}

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
                >
                  {t.submit}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
