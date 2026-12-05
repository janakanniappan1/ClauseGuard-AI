"use client";

import React, { useEffect, useState } from "react";
import {
  Building2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  Info,
  Save,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import {
  CompanyProfileInput,
  fetchCompanyProfile,
  saveCompanyProfile,
  seedDemoCompanyProfile,
} from "@/lib/phase4-api";

const EMPTY_PROFILE: CompanyProfileInput = {
  legal_name: "",
  business_constitution: "",
  year_of_establishment: null,
  gst_registration_status: "",
  pan_availability_status: "",
  msme_udyam_status: "",
  registered_address: "",
  industry_categories: "",
  supply_experience: "",
  contact_person: "",
  contact_designation: "",
  is_demo_sample: false,
};

export function CompanyProfileWorkspace() {
  const [form, setForm] = useState<CompanyProfileInput>(EMPTY_PROFILE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const profile = await fetchCompanyProfile();
        if (profile) {
          setForm({
            legal_name: profile.legal_name,
            business_constitution: profile.business_constitution,
            year_of_establishment: profile.year_of_establishment,
            gst_registration_status: profile.gst_registration_status,
            pan_availability_status: profile.pan_availability_status,
            msme_udyam_status: profile.msme_udyam_status,
            registered_address: profile.registered_address,
            industry_categories: profile.industry_categories,
            supply_experience: profile.supply_experience,
            contact_person: profile.contact_person,
            contact_designation: profile.contact_designation,
            is_demo_sample: profile.is_demo_sample,
          });
          setLastUpdated(profile.updated_at);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to load company profile."
        );
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const saved = await saveCompanyProfile(form);
      setLastUpdated(saved.updated_at);
      setSuccess("Company profile saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSeedDemo() {
    setSeeding(true);
    setError(null);
    setSuccess(null);
    try {
      const demo = await seedDemoCompanyProfile();
      setForm({
        legal_name: demo.legal_name,
        business_constitution: demo.business_constitution,
        year_of_establishment: demo.year_of_establishment,
        gst_registration_status: demo.gst_registration_status,
        pan_availability_status: demo.pan_availability_status,
        msme_udyam_status: demo.msme_udyam_status,
        registered_address: demo.registered_address,
        industry_categories: demo.industry_categories,
        supply_experience: demo.supply_experience,
        contact_person: demo.contact_person,
        contact_designation: demo.contact_designation,
        is_demo_sample: demo.is_demo_sample,
      });
      setLastUpdated(demo.updated_at);
      setSuccess("Loaded synthetic DEMO SAMPLE company profile.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load demo profile.");
    } finally {
      setSeeding(false);
    }
  }

  function updateField<K extends keyof CompanyProfileInput>(
    key: K,
    value: CompanyProfileInput[K]
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F3EC] px-3 py-1 text-xs font-medium text-[#173F36]">
              <Building2 className="h-3.5 w-3.5 text-[#28745C]" aria-hidden="true" />
              Phase 4 · Company Profile
            </span>
            <span className="rounded-full bg-[#FFF4E5] px-3 py-1 text-xs font-medium text-[#92400E]">
              User-entered (Unverified)
            </span>
            {form.is_demo_sample && (
              <span className="rounded-full border border-[#E7EDE9] bg-white px-3 py-1 text-xs font-semibold text-[#173F36]">
                DEMO SAMPLE
              </span>
            )}
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#172B27] sm:text-[28px]">
            Company Profile
          </h1>
          <p className="mt-1 text-sm text-[#52615B]">
            Maintain your organisation&apos;s background details. Documentary
            verification is performed strictly against Evidence Vault PDFs.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSeedDemo}
          disabled={seeding || loading}
          className="cg-transition inline-flex items-center gap-2 rounded-[12px] border border-[#E7EDE9] bg-white px-4 py-2 text-xs font-medium text-[#173F36] shadow-2xs hover:border-[#28745C]/40 hover:bg-[#E8F3EC]/50 disabled:opacity-60"
        >
          {seeding ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="h-3.5 w-3.5 text-[#28745C]" aria-hidden="true" />
          )}
          <span>Load DEMO SAMPLE Profile</span>
        </button>
      </header>

      <div
        role="note"
        className="flex items-start gap-2.5 rounded-[14px] border border-[#E7EDE9] bg-[#E8F3EC]/55 px-4 py-3 text-xs text-[#173F36]"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#28745C]" aria-hidden="true" />
        <span>
          Profile fields entered here are treated as{" "}
          <strong>user-entered context (unverified)</strong>. Tender
          requirements are only marked <strong>MATCHED</strong> when supported
          by verified PDFs in the Evidence Vault.
        </span>
      </div>

      <Card>
        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-[10px] bg-[#FDECEC] px-3.5 py-3 text-sm text-[#7A1F1F]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mb-4 flex items-start gap-2.5 rounded-[10px] bg-[#E8F3EC] px-3.5 py-3 text-sm text-[#173F36]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#28745C]" aria-hidden="true" />
            <span>{success}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-10 text-xs text-[#52615B]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            Loading company profile...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#172B27]">
                  Company Legal Name
                </label>
                <input
                  type="text"
                  value={form.legal_name}
                  onChange={(e) => updateField("legal_name", e.target.value)}
                  placeholder="e.g. Cartford MedTech Supplies Pvt. Ltd."
                  className="w-full rounded-[10px] border border-[#E7EDE9] bg-white px-3.5 py-2.5 text-sm text-[#172B27] focus:border-[#28745C] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#172B27]">
                  Business Constitution / Type
                </label>
                <input
                  type="text"
                  value={form.business_constitution}
                  onChange={(e) =>
                    updateField("business_constitution", e.target.value)
                  }
                  placeholder="e.g. Private Limited / Proprietorship / LLP"
                  className="w-full rounded-[10px] border border-[#E7EDE9] bg-white px-3.5 py-2.5 text-sm text-[#172B27] focus:border-[#28745C] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#172B27]">
                  Year of Establishment
                </label>
                <input
                  type="number"
                  value={form.year_of_establishment ?? ""}
                  onChange={(e) =>
                    updateField(
                      "year_of_establishment",
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                  placeholder="e.g. 2019"
                  className="w-full rounded-[10px] border border-[#E7EDE9] bg-white px-3.5 py-2.5 text-sm text-[#172B27] focus:border-[#28745C] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#172B27]">
                  GST Registration Status
                </label>
                <input
                  type="text"
                  value={form.gst_registration_status}
                  onChange={(e) =>
                    updateField("gst_registration_status", e.target.value)
                  }
                  placeholder="e.g. Registered / Composition / Not Registered"
                  className="w-full rounded-[10px] border border-[#E7EDE9] bg-white px-3.5 py-2.5 text-sm text-[#172B27] focus:border-[#28745C] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#172B27]">
                  PAN Availability Status
                </label>
                <input
                  type="text"
                  value={form.pan_availability_status}
                  onChange={(e) =>
                    updateField("pan_availability_status", e.target.value)
                  }
                  placeholder="e.g. Available"
                  className="w-full rounded-[10px] border border-[#E7EDE9] bg-white px-3.5 py-2.5 text-sm text-[#172B27] focus:border-[#28745C] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#172B27]">
                  MSME / Udyam Registration Status
                </label>
                <input
                  type="text"
                  value={form.msme_udyam_status}
                  onChange={(e) =>
                    updateField("msme_udyam_status", e.target.value)
                  }
                  placeholder="e.g. Udyam Micro / Small Enterprise"
                  className="w-full rounded-[10px] border border-[#E7EDE9] bg-white px-3.5 py-2.5 text-sm text-[#172B27] focus:border-[#28745C] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#172B27]">
                  Contact Person
                </label>
                <input
                  type="text"
                  value={form.contact_person}
                  onChange={(e) => updateField("contact_person", e.target.value)}
                  placeholder="e.g. Authorised Signatory Name"
                  className="w-full rounded-[10px] border border-[#E7EDE9] bg-white px-3.5 py-2.5 text-sm text-[#172B27] focus:border-[#28745C] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#172B27]">
                  Designation
                </label>
                <input
                  type="text"
                  value={form.contact_designation}
                  onChange={(e) =>
                    updateField("contact_designation", e.target.value)
                  }
                  placeholder="e.g. Director / Proprietor"
                  className="w-full rounded-[10px] border border-[#E7EDE9] bg-white px-3.5 py-2.5 text-sm text-[#172B27] focus:border-[#28745C] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#172B27]">
                Registered Business Address
              </label>
              <input
                type="text"
                value={form.registered_address}
                onChange={(e) =>
                  updateField("registered_address", e.target.value)
                }
                placeholder="City, State, PIN"
                className="w-full rounded-[10px] border border-[#E7EDE9] bg-white px-3.5 py-2.5 text-sm text-[#172B27] focus:border-[#28745C] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#172B27]">
                Industry &amp; Business Categories
              </label>
              <input
                type="text"
                value={form.industry_categories}
                onChange={(e) =>
                  updateField("industry_categories", e.target.value)
                }
                placeholder="e.g. Hospital Furniture, Medical Equipment"
                className="w-full rounded-[10px] border border-[#E7EDE9] bg-white px-3.5 py-2.5 text-sm text-[#172B27] focus:border-[#28745C] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#172B27]">
                Relevant Supply / Service Experience
              </label>
              <textarea
                rows={3}
                value={form.supply_experience}
                onChange={(e) =>
                  updateField("supply_experience", e.target.value)
                }
                placeholder="Summary of past government / PSU / institutional supply experience"
                className="w-full rounded-[10px] border border-[#E7EDE9] bg-white px-3.5 py-2.5 text-sm text-[#172B27] focus:border-[#28745C] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <span className="text-xs text-[#52615B]">
                {lastUpdated
                  ? `Last saved: ${new Date(lastUpdated).toLocaleString()}`
                  : "Not saved yet"}
              </span>

              <button
                type="submit"
                disabled={saving}
                className="cg-transition inline-flex items-center gap-2 rounded-[12px] bg-[#173F36] px-5 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-[#28745C] disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" aria-hidden="true" />
                    <span>Save Company Profile</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}

