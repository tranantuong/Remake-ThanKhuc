export const MELEE_PHASES = Object.freeze({
  IDLE: 'idle',
  DASH_IN: 'dash_in',
  ATTACK: 'attack',
  RETURN: 'return',
});

export const BATTLE_STATES = Object.freeze({
  INIT: 'INIT',
  TURN_START: 'TURN_START',
  PLAYER_INPUT: 'PLAYER_INPUT',
  QTE_ACTIVE: 'QTE_ACTIVE',
  SKILL_RESOLVE: 'SKILL_RESOLVE',
  COMPANION_ACTION: 'COMPANION_ACTION',
  ENEMY_TURN: 'ENEMY_TURN',
  CHECK_RESULT: 'CHECK_RESULT',
  BATTLE_END: 'BATTLE_END',
});

const ALLOWED_TRANSITIONS = Object.freeze({
  [BATTLE_STATES.INIT]: [BATTLE_STATES.TURN_START, BATTLE_STATES.BATTLE_END],
  [BATTLE_STATES.TURN_START]: [
    BATTLE_STATES.PLAYER_INPUT,
    BATTLE_STATES.CHECK_RESULT,
    BATTLE_STATES.BATTLE_END,
  ],
  [BATTLE_STATES.PLAYER_INPUT]: [
    BATTLE_STATES.QTE_ACTIVE,
    BATTLE_STATES.SKILL_RESOLVE,
    BATTLE_STATES.COMPANION_ACTION,
    BATTLE_STATES.CHECK_RESULT,
    BATTLE_STATES.BATTLE_END,
  ],
  [BATTLE_STATES.QTE_ACTIVE]: [BATTLE_STATES.SKILL_RESOLVE, BATTLE_STATES.CHECK_RESULT],
  [BATTLE_STATES.SKILL_RESOLVE]: [
    BATTLE_STATES.COMPANION_ACTION,
    BATTLE_STATES.ENEMY_TURN,
    BATTLE_STATES.CHECK_RESULT,
    BATTLE_STATES.BATTLE_END,
  ],
  [BATTLE_STATES.COMPANION_ACTION]: [
    BATTLE_STATES.ENEMY_TURN,
    BATTLE_STATES.CHECK_RESULT,
    BATTLE_STATES.BATTLE_END,
  ],
  [BATTLE_STATES.ENEMY_TURN]: [BATTLE_STATES.CHECK_RESULT, BATTLE_STATES.BATTLE_END],
  [BATTLE_STATES.CHECK_RESULT]: [BATTLE_STATES.TURN_START, BATTLE_STATES.BATTLE_END],
  [BATTLE_STATES.BATTLE_END]: [BATTLE_STATES.INIT],
});

export class BattleStateMachine {
  constructor(initialState = BATTLE_STATES.INIT) {
    this.currentState = initialState;
    this.previousState = null;
    this.listeners = new Set();
  }

  get state() {
    return this.currentState;
  }

  is(state) {
    return this.currentState === state;
  }

  onChange(listener) {
    if (typeof listener === 'function') {
      this.listeners.add(listener);
    }
    return () => this.listeners.delete(listener);
  }

  transition(nextState, payload = null) {
    const allowed = ALLOWED_TRANSITIONS[this.currentState] || [];
    if (!allowed.includes(nextState)) {
      throw new Error(`Invalid battle transition: ${this.currentState} -> ${nextState}`);
    }

    this.previousState = this.currentState;
    this.currentState = nextState;

    for (const listener of this.listeners) {
      listener(nextState, this.previousState, payload);
    }

    return this.currentState;
  }

  reset(state = BATTLE_STATES.INIT) {
    this.previousState = this.currentState;
    this.currentState = state;
    for (const listener of this.listeners) {
      listener(state, this.previousState, null);
    }
  }
}
