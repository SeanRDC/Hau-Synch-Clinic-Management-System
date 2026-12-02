# Request and response schemas for patient records.

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.enums import EducationLevel, PatientType, Sex
from app.schemas.common import OptionalText, ORMModel


FindingText = Field(default=None, max_length=500)


class MedicalExam(BaseModel):
    """The baseline examination on the clinic's medical record forms.

    FM-SSA-MDS-8008 (learners) asks for the physical examination and the past and family
    medical history; FM-SSA-MDS-8018 (employees) for the physical examination, the OB-GYN
    history, remarks and recommendations. A yes/no question left unanswered is None.
    """

    model_config = ConfigDict(extra="forbid")

    examined_on: date | None = None
    examined_by: OptionalText = Field(default=None, max_length=120)
    height_cm: float | None = Field(default=None, gt=30, le=250)
    weight_kg: float | None = Field(default=None, gt=1, le=300)
    temperature_c: float | None = Field(default=None, ge=34, le=43)

    heent: OptionalText = FindingText
    neck: OptionalText = FindingText
    lungs: OptionalText = FindingText
    abdomen: OptionalText = FindingText
    extremities: OptionalText = FindingText
    skin: OptionalText = FindingText
    other_findings: OptionalText = None

    previous_hospitalization: bool | None = None
    hospitalization_details: OptionalText = FindingText
    # What the allergies are is the patient's allergies field, shown as an alert on visits.
    has_allergies: bool | None = None
    asthma: bool | None = None
    diabetes: bool | None = None
    hypertension: bool | None = None
    heart_disease: bool | None = None
    bone_fracture: bool | None = None
    surgical_procedure: bool | None = None
    convulsion_seizure: bool | None = None
    other_systemic_disease: bool | None = None
    systemic_disease_diagnosis: OptionalText = FindingText

    family_diabetes: bool | None = None
    family_hypertension: bool | None = None
    family_others: OptionalText = FindingText

    obgyn_history: OptionalText = None
    remarks: OptionalText = None
    recommendations: OptionalText = None


class PatientBase(BaseModel):
    education_level: EducationLevel | None = None
    other_description: OptionalText = Field(default=None, max_length=120)
    middle_name: OptionalText = Field(default=None, max_length=80)
    birth_date: date | None = None
    sex: Sex | None = None
    department: OptionalText = Field(default=None, max_length=120)
    program_or_position: OptionalText = Field(default=None, max_length=120)
    contact_number: OptionalText = Field(default=None, max_length=30)
    email: OptionalText = Field(default=None, max_length=120)
    address: OptionalText = Field(default=None, max_length=255)
    civil_status: OptionalText = Field(default=None, max_length=30)
    nationality: OptionalText = Field(default=None, max_length=60)
    religion: OptionalText = Field(default=None, max_length=60)
    nature_of_work: OptionalText = Field(default=None, max_length=120)
    guardian_name: OptionalText = Field(default=None, max_length=120)
    guardian_relationship: OptionalText = Field(default=None, max_length=50)
    guardian_contact: OptionalText = Field(default=None, max_length=30)
    blood_type: OptionalText = Field(default=None, max_length=5)
    allergies: OptionalText = None
    medical_conditions: OptionalText = None
    medication_restrictions: OptionalText = None
    activity_restrictions: OptionalText = None
    medical_history: OptionalText = None
    notes: OptionalText = None
    medical_exam: MedicalExam | None = None


class PatientCreate(PatientBase):
    patient_type: PatientType
    # Only an Others patient may leave it out; the clinic then assigns OTH-000123.
    id_number: OptionalText = Field(default=None, max_length=30)
    last_name: str = Field(min_length=1, max_length=80)
    first_name: str = Field(min_length=1, max_length=80)
    consent_on_file: bool = False

    @model_validator(mode="after")
    def _check_type_fields(self) -> "PatientCreate":
        if self.patient_type == PatientType.OTHER:
            if not self.other_description:
                raise ValueError("Describe who an Others patient is, e.g. a visitor or contractor")
        elif not self.id_number:
            raise ValueError("Students and employees need an ID number")
        return self


class PatientUpdate(PatientBase):
    patient_type: PatientType | None = None
    id_number: str | None = Field(default=None, min_length=1, max_length=30)
    last_name: str | None = Field(default=None, min_length=1, max_length=80)
    first_name: str | None = Field(default=None, min_length=1, max_length=80)
    consent_on_file: bool | None = None


class PatientSummary(ORMModel):
    id: int
    patient_type: PatientType
    education_level: EducationLevel | None
    other_description: str | None
    id_number: str
    last_name: str
    first_name: str
    middle_name: str | None
    full_name: str
    age: int | None
    sex: Sex | None
    department: str | None
    is_archived: bool
    archived_at: datetime | None
    archived_by_name: str | None


class PatientAlerts(ORMModel):
    allergies: str | None
    medical_conditions: str | None
    medication_restrictions: str | None
    activity_restrictions: str | None


class PatientOut(PatientSummary, PatientAlerts):
    birth_date: date | None
    program_or_position: str | None
    contact_number: str | None
    email: str | None
    address: str | None
    civil_status: str | None
    nationality: str | None
    religion: str | None
    nature_of_work: str | None
    guardian_name: str | None
    guardian_relationship: str | None
    guardian_contact: str | None
    blood_type: str | None
    medical_history: str | None
    notes: str | None
    medical_exam: MedicalExam | None
    consent_on_file: bool
    created_at: datetime
    updated_at: datetime


class PatientDetail(PatientOut):
    visit_count: int
    last_visit_date: date | None
