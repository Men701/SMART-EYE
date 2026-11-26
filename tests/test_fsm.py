"""State machine: рұқсат етілмеген ауысу ешқашан өтпейді (§5.2, property-based)."""
import random

import pytest

from app.fsm import CASE_STATUS, EVENT_STATUS, ITEM_STATUS, TransitionError, can, check

MACHINES = {
    "event": EVENT_STATUS,
    "item": ITEM_STATUS,
    "case": CASE_STATUS,
}


@pytest.mark.parametrize("name,machine", MACHINES.items())
def test_random_walks_never_allow_illegal_transition(name, machine):
    rng = random.Random(42)
    states = list(machine)
    for _ in range(3000):
        src = rng.choice(states)
        dst = rng.choice(states + ["unknown_state"])
        if can(machine, src, dst):
            check(machine, src, dst)          # рұқсат етілген — қате жоқ
        else:
            with pytest.raises(TransitionError):
                check(machine, src, dst)


def test_terminal_states_are_terminal():
    for machine in MACHINES.values():
        for state, nxt in machine.items():
            if nxt == set():
                assert not can(machine, state, state) or state in nxt


def test_all_targets_exist_as_states():
    for name, machine in MACHINES.items():
        for src, targets in machine.items():
            for t in targets:
                assert t in machine, f"{name}: {src} → {t} белгісіз күй"


def test_event_false_alarm_cannot_be_resolved_directly():
    assert not can(EVENT_STATUS, "false_alarm", "resolved")


def test_item_reservation_can_be_released_back_to_storage():
    assert can(ITEM_STATUS, "reserved", "stored")
