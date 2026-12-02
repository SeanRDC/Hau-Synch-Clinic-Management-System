# Tests that the demo seed fills every screen for today and that its reset never touches real accounts.

from datetime import timedelta

import pytest
from sqlalchemy import delete, func, select

from app.core.clock import clinic_today
from app.core.config import settings
from app.core.permissions import Role
from app.models import Appointment, Attachment, Medicine, MedkitRequest, Patient, Report, User, Visit
from app.models.enums import AppointmentStatus, VisitDisposition, VisitStatus
from app.services import dashboard
from scripts import backup, seed_demo


def _empty(db):
    db.execute(delete(User))
    db.commit()


def _count(db, model, *where):
    return db.scalar(select(func.count()).select_from(model).where(*where))


def test_the_dashboard_shows_a_busy_clinic_day(db):
    _empty(db)
    seed_demo.seed(db)

    coordinator = db.scalar(select(User).where(User.username == "coordinator"))
    board = dashboard.build(db, coordinator)
    assert board.stats.visits_today >= 12
    assert board.stats.open_visits >= 5
    assert board.stats.completed_today >= 5
    statuses = {a.status for a in board.todays_appointments}
    # Cancelled ones stay off the dashboard; the Appointments screen lists them.
    assert {AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED, AppointmentStatus.COMPLETED,
            AppointmentStatus.NO_SHOW} <= statuses
    assert _count(db, Appointment, Appointment.scheduled_date == clinic_today(),
                  Appointment.status == AppointmentStatus.CANCELLED) >= 1
    assert board.notifications.items, "the coordinator has alerts to read"


def test_every_other_screen_has_something_to_show(db):
    _empty(db)
    seed_demo.seed(db)
    today = clinic_today()

    assert _count(db, Patient) >= 25
    assert _count(db, Patient, Patient.is_archived.is_(True)) >= 1
    # Admitted and still resting in the infirmary.
    assert _count(db, Visit, Visit.visit_date == today,
                  Visit.disposition == VisitDisposition.ADMITTED,
                  Visit.released_at.is_(None)) >= 1
    assert _count(db, Visit, Visit.visit_date == today, Visit.status == VisitStatus.CANCELLED) >= 1
    # Upcoming appointments over the next days, so the calendar is not empty after today.
    assert _count(db, Appointment, Appointment.scheduled_date > today,
                  Appointment.scheduled_date <= today + timedelta(days=14)) >= 6
    assert _count(db, Medicine, Medicine.quantity_on_hand <= Medicine.low_stock_threshold) >= 2
    assert _count(db, MedkitRequest, MedkitRequest.overdue_notified_at.is_not(None)) >= 1
    assert _count(db, Attachment) >= 2
    assert _count(db, Report) >= 1
    # Months of history for the reports' trend.
    assert _count(db, Visit, Visit.visit_date < today.replace(day=1)) >= 200


def test_the_attachments_are_real_files(db):
    _empty(db)
    seed_demo.seed(db)

    for attachment in db.scalars(select(Attachment)):
        assert (settings.upload_dir / attachment.stored_filename).stat().st_size == attachment.size_bytes


def test_reset_refuses_when_a_real_account_exists(db):
    _empty(db)
    seed_demo.seed(db)
    db.add(User(username="mdelacruz", full_name="Dela Cruz, M", role=Role.CLINIC_STAFF.value,
                password_hash="x"))
    db.commit()

    with pytest.raises(seed_demo.NotADemoDatabase):
        seed_demo.reset(db)
    assert _count(db, Patient) >= 25


def test_reset_backs_up_and_replaces_the_demo_with_a_fresh_one(db):
    _empty(db)
    seed_demo.seed(db)
    patients_before = _count(db, Patient)
    backups_before = len(backup.list_backups())

    seed_demo.reset(db)
    seed_demo.seed(db)

    assert _count(db, Patient) == patients_before
    assert _count(db, User) == len(seed_demo.USERS)
    assert len(backup.list_backups()) == backups_before + 1
