"""
routes/goals.py — Savings goals: create, track progress, update, delete.

Endpoints:
  GET    /goals          — list all goals for the user
  GET    /goals/plan     — how much each goal holds back from spending this pay cycle
  POST   /goals          — create a goal
  PATCH  /goals/{id}     — update fields (name, amounts, date, linked account)
  DELETE /goals/{id}     — delete permanently
"""

import datetime
import math

from fastapi import APIRouter, Depends, HTTPException, Query

from auth import get_current_user
from database import get_db
from models import GoalCreate, GoalUpdate, GoalResponse, GoalPlanItem, GoalPlanResponse

router = APIRouter()

_PATCHABLE = {"name", "target_amount", "current_amount", "target_date", "linked_account_id"}


def _get_or_404(db, goal_id: int, user_id: int):
    row = db.execute(
        "SELECT * FROM savings_goals WHERE id = ? AND user_id = ?",
        (goal_id, user_id),
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Goal not found")
    return row


@router.get("", response_model=list[GoalResponse])
def list_goals(
    current_user: dict = Depends(get_current_user),
    db=Depends(get_db),
):
    """Return all savings goals ordered by creation date."""
    rows = db.execute(
        "SELECT * FROM savings_goals WHERE user_id = ? ORDER BY created_at ASC",
        (current_user["id"],),
    ).fetchall()
    return [dict(r) for r in rows]


def plan_goal(goal: dict, contributed: float, cycle_start: datetime.date, cycle_days: int) -> dict:
    """
    Work out what one goal holds back from spending in the current pay cycle.

    reserve   = (what was still needed at the start of the cycle) / (pay cycles left until target_date)
    set_aside = the larger of the reserve and what was actually added this cycle

    Money added to a goal is gone from the spending pool but is not logged as an
    expense, so it stays held back for the rest of the cycle. A goal without a
    target date has no reserve; only what was actually added counts.
    """
    target  = float(goal["target_amount"])
    current = float(goal["current_amount"])
    remaining = max(target - current, 0.0)

    reserve = 0.0
    cycles_left = None
    if goal["target_date"]:
        try:
            target_date = datetime.date.fromisoformat(goal["target_date"])
        except ValueError:
            target_date = None
        if target_date:
            days_to_target = (target_date - cycle_start).days + 1
            cycles_left = max(math.ceil(days_to_target / cycle_days), 1)
            at_start = min(max(current - contributed, 0.0), target)
            reserve = (target - at_start) / cycles_left

    return {
        "id": goal["id"],
        "name": goal["name"],
        "target_date": goal["target_date"],
        "remaining": round(remaining, 2),
        "cycles_left": cycles_left,
        "reserve": round(reserve, 2),
        "contributed": round(contributed, 2),
        "set_aside": round(max(reserve, contributed, 0.0), 2),
    }


@router.get("/plan", response_model=GoalPlanResponse)
def goals_plan(
    cycle_start: str = Query(..., description="First day of the pay cycle, YYYY-MM-DD"),
    cycle_end:   str = Query(..., description="Last day of the pay cycle, YYYY-MM-DD"),
    current_user: dict = Depends(get_current_user),
    db=Depends(get_db),
):
    """Return how much each goal holds back from spending in the given pay cycle."""
    try:
        start = datetime.date.fromisoformat(cycle_start)
        end   = datetime.date.fromisoformat(cycle_end)
    except ValueError:
        raise HTTPException(status_code=400, detail="Dates must be YYYY-MM-DD")
    if end < start:
        raise HTTPException(status_code=400, detail="cycle_end must not be before cycle_start")
    cycle_days = (end - start).days + 1

    goals = db.execute(
        "SELECT * FROM savings_goals WHERE user_id = ? ORDER BY created_at ASC",
        (current_user["id"],),
    ).fetchall()
    contrib_rows = db.execute(
        """SELECT goal_id, SUM(amount) AS total FROM goal_contributions
           WHERE user_id = ? AND date >= ? GROUP BY goal_id""",
        (current_user["id"], cycle_start),
    ).fetchall()
    contributed = {row["goal_id"]: row["total"] or 0.0 for row in contrib_rows}

    items = [
        plan_goal(dict(g), contributed.get(g["id"], 0.0), start, cycle_days)
        for g in goals
    ]
    items = [GoalPlanItem(**i) for i in items]
    return GoalPlanResponse(
        total_set_aside=round(sum(i.set_aside for i in items), 2),
        goals=items,
    )


@router.post("", response_model=GoalResponse, status_code=201)
def create_goal(
    body: GoalCreate,
    current_user: dict = Depends(get_current_user),
    db=Depends(get_db),
):
    """Create a new savings goal."""
    db.execute(
        """INSERT INTO savings_goals
           (user_id, name, target_amount, current_amount, target_date, linked_account_id)
           VALUES (?, ?, ?, ?, ?, ?)""",
        (
            current_user["id"], body.name, body.target_amount,
            body.current_amount, body.target_date, body.linked_account_id,
        ),
    )
    row_id = db.execute("SELECT last_insert_rowid()").fetchone()[0]
    # A starting balance was saved before this cycle's paycheque, so it is not
    # recorded as a contribution.
    return dict(db.execute("SELECT * FROM savings_goals WHERE id = ?", (row_id,)).fetchone())


@router.patch("/{goal_id}", response_model=GoalResponse)
def update_goal(
    goal_id: int,
    body: GoalUpdate,
    current_user: dict = Depends(get_current_user),
    db=Depends(get_db),
):
    """Update one or more fields of an existing goal."""
    before = _get_or_404(db, goal_id, current_user["id"])

    fields = {k: v for k, v in body.model_dump(exclude_unset=True).items() if k in _PATCHABLE}
    if not fields:
        raise HTTPException(status_code=400, detail="No valid fields to update")

    sets = ", ".join(f"{k} = ?" for k in fields)
    vals = list(fields.values()) + [goal_id, current_user["id"]]
    db.execute(
        f"UPDATE savings_goals SET {sets} WHERE id = ? AND user_id = ?",
        vals,
    )
    if "current_amount" in fields and fields["current_amount"] is not None:
        delta = float(fields["current_amount"]) - float(before["current_amount"])
        if abs(delta) >= 0.005:
            db.execute(
                "INSERT INTO goal_contributions (user_id, goal_id, amount, date) VALUES (?, ?, ?, ?)",
                (current_user["id"], goal_id, delta, datetime.date.today().isoformat()),
            )
    return dict(db.execute("SELECT * FROM savings_goals WHERE id = ?", (goal_id,)).fetchone())


@router.delete("/{goal_id}", status_code=204)
def delete_goal(
    goal_id: int,
    current_user: dict = Depends(get_current_user),
    db=Depends(get_db),
):
    """Permanently delete a goal."""
    _get_or_404(db, goal_id, current_user["id"])
    db.execute(
        "DELETE FROM goal_contributions WHERE goal_id = ? AND user_id = ?",
        (goal_id, current_user["id"]),
    )
    db.execute(
        "DELETE FROM savings_goals WHERE id = ? AND user_id = ?",
        (goal_id, current_user["id"]),
    )
