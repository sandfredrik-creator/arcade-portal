// MARBLE MADNESS — Complete Arcade Game Loop, Timer Carryover, VS AI Rival & Attract Demo

import { COURSE_PALETTES, HI_SCORE_KEY, SCORE } from './constants.js';
import { createCourse } from './courses.js';
import {
  computeAiInput,
  createEnemyStates,
  createMarble,
  resolveMarbleCollision,
  stepEnemies,
  stepMarble,
} from './physics.js';

function loadHiScore() {
  try {
    const v = parseInt(localStorage.getItem(HI_SCORE_KEY) || '0', 10);
    return Number.isFinite(v) && v >= 0 ? v : 0;
  } catch {
    return 0;
  }
}

function saveHiScore(score) {
  try {
    localStorage.setItem(HI_SCORE_KEY, String(Math.floor(score)));
  } catch { /* ignore */ }
}

export class MarbleGame {
  constructor({ renderer, audio, input, ui, initialMode = '1p', isPortalDemo = false }) {
    this.renderer = renderer;
    this.audio = audio;
    this.input = input;
    this.ui = ui;
    this.mode = initialMode === 'ai' ? 'ai' : '1p';
    this.isPortalDemo = isPortalDemo;

    this.state = 'attract'; // attract | intro | playing | course_clear | paused | gameover | victory
    this.courseIndex = 0;
    this.course = null;
    this.marbles = [];
    this.enemies = [];

    this.score = 0;
    this.hiScore = loadHiScore();
    this.timer = SCORE.START_TIMER;
    this.totalDeaths = 0;
    this.courseTime = 0;
    this.stateTimer = 0;
    this.introStage = 0;
    this.lastIntSec = 99;
    this.calloutTimer = 0;
    this.rivalFinishedFirst = false;

    // Attract demo cycles smoothly across courses
    this.attractCourseIdx = 0;
    this.loadCourse(0, { keepTimer: false, isAttract: true });
    this.ui.syncMode(this.mode);
    this.ui.showOverlay('title');
    this.syncHud();
  }

  loadCourse(index, { keepTimer = false, isAttract = false } = {}) {
    this.courseIndex = index % COURSE_PALETTES.length;
    this.course = createCourse(this.courseIndex);
    this.courseTime = 0;
    this.rivalFinishedFirst = false;

    const p1 = createMarble('p1', this.course.startPos.x, this.course.startPos.z, this.course, 0);
    this.marbles = [p1];

    if (this.mode === 'ai' || isAttract) {
      const rival = createMarble('rival', this.course.rivalStartPos.x, this.course.rivalStartPos.z, this.course, 0);
      this.marbles.push(rival);
    }

    this.enemies = createEnemyStates(this.course, 0);
    this.renderer.loadCourse(this.course);

    if (!isAttract) {
      if (!keepTimer) {
        this.timer = SCORE.START_TIMER;
      } else {
        this.timer = Math.min(SCORE.MAX_TIMER, Math.ceil(this.timer) + this.course.palette.timeBonus);
      }
      this.lastIntSec = Math.ceil(this.timer);
    }
  }

  startNewGame() {
    this.audio.unlock();
    this.isPortalDemo = false;
    this.score = 0;
    this.totalDeaths = 0;
    this.loadCourse(0, { keepTimer: false, isAttract: false });
    this._enterIntro();
  }

  _enterIntro() {
    this.state = 'intro';
    this.stateTimer = 1.45;
    this.introStage = 0;
    this.ui.showOverlay(null);
    this.ui.showBanner(
      `RACE ${this.courseIndex + 1} · ${this.course.name}`,
      this.course.subtitle,
      'READY...'
    );
    this.audio.playCountdown(false);
    this.syncHud();
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.audio.updateRollHum(0, false, false, false);
      this.audio.stopMusic();
      this.ui.showOverlay('pause');
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.ui.showOverlay(null);
      this.audio.startMusic(this.course.palette.musicTrack);
    }
  }

  restartGame() {
    this.audio.stopMusic();
    this.startNewGame();
  }

  advanceFromCourseClear() {
    if (this.state !== 'course_clear') return;
    if (this.courseIndex + 1 >= COURSE_PALETTES.length) {
      this.state = 'victory';
      this.audio.stopMusic();
      this.ui.showVictory({
        score: this.score,
        hiScore: this.hiScore,
        deaths: this.totalDeaths,
      });
    } else {
      this.loadCourse(this.courseIndex + 1, { keepTimer: true, isAttract: false });
      this._enterIntro();
    }
  }

  addScore(pts) {
    this.score += pts;
    if (this.score > this.hiScore) {
      this.hiScore = this.score;
      saveHiScore(this.hiScore);
    }
  }

  showCallout(text, kind = 'info') {
    this.calloutTimer = 1.35;
    this.ui.showCallout(text, kind);
  }

  step(dt) {
    const inp = this.input.poll();
    this.ui.syncGamepad(inp.gamepadCount, inp.gamepadBadge);

    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.ui.hideCallout();
    }

    if (this.state === 'paused' || this.state === 'gameover' || this.state === 'victory') {
      this.audio.updateRollHum(0, false, false, false);
      this.renderer.render(this.course, this.marbles, this.enemies, this.courseTime, dt);
      return;
    }

    if (this.state === 'attract') {
      this.courseTime += dt;
      const events = [];
      const p1 = this.marbles[0];
      const rival = this.marbles[1];
      if (p1) stepMarble(p1, this.course, dt, this.courseTime, computeAiInput(p1, this.course, this.enemies, this.courseTime, 0.92), events);
      if (rival) stepMarble(rival, this.course, dt, this.courseTime, computeAiInput(rival, this.course, this.enemies, this.courseTime, 0.85), events);
      if (p1 && rival) resolveMarbleCollision(p1, rival, events);
      stepEnemies(this.enemies, this.marbles, this.course, dt, this.courseTime, events);

      for (const ev of events) {
        if (ev.type === 'death') {
          this.renderer.spawnParticles(ev.reason === 'acid' ? 'acid' : 'shatter', ev.x, ev.y, ev.z);
        } else if (ev.type === 'clack' || ev.type === 'bumper') {
          this.renderer.spawnParticles(ev.type, ev.x, ev.y, ev.z);
        }
      }

      if ((p1 && p1.state === 'finished') || this.courseTime > 26) {
        this.attractCourseIdx = (this.attractCourseIdx + 1) % COURSE_PALETTES.length;
        this.loadCourse(this.attractCourseIdx, { keepTimer: false, isAttract: true });
        this.syncHud();
      }

      this.renderer.render(this.course, this.marbles, this.enemies, this.courseTime, dt);
      return;
    }

    if (this.state === 'intro') {
      this.courseTime += dt;
      this.stateTimer -= dt;
      if (this.introStage === 0 && this.stateTimer <= 0.45) {
        this.introStage = 1;
        this.ui.showBanner(
          `RACE ${this.courseIndex + 1} · ${this.course.name}`,
          this.course.subtitle,
          'GO!'
        );
        this.audio.playCountdown(true);
      }
      if (this.stateTimer <= 0) {
        this.state = 'playing';
        this.ui.hideBanner();
        this.audio.startMusic(this.course.palette.musicTrack);
      }
      this.renderer.render(this.course, this.marbles, this.enemies, this.courseTime, dt);
      return;
    }

    if (this.state === 'course_clear') {
      this.courseTime += dt;
      this.stateTimer -= dt;
      this.audio.updateRollHum(0, false, false, false);
      const events = [];
      for (const m of this.marbles) stepMarble(m, this.course, dt, this.courseTime, { x: 0, z: 0 }, events);
      this.renderer.render(this.course, this.marbles, this.enemies, this.courseTime, dt);
      if (this.stateTimer <= 0) {
        this.advanceFromCourseClear();
      }
      return;
    }

    // === STATE: PLAYING ===
    this.courseTime += dt;
    this.timer = Math.max(0, this.timer - dt);

    const intSec = Math.ceil(this.timer);
    if (intSec < this.lastIntSec) {
      this.lastIntSec = intSec;
      if (intSec <= 10 && intSec > 0) {
        this.audio.playLowTimeTick();
      }
    }
    this.audio.setMusicUrgency(this.timer <= 10);

    if (this.timer <= 0) {
      this.state = 'gameover';
      this.audio.updateRollHum(0, false, false, false);
      this.audio.stopMusic();
      this.audio.playGameOver();
      this.input.rumble(0.65, 0.4, 300);
      this.ui.showGameOver({
        score: this.score,
        hiScore: this.hiScore,
        race: `${this.courseIndex + 1} · ${this.course.name}`,
      });
      this.syncHud();
      return;
    }

    // Fixed physics substeps (2x) for rock-solid high-speed slope & collision precision
    const subDt = dt * 0.5;
    const events = [];
    const p1 = this.marbles[0];
    const rival = this.marbles[1];

    for (let s = 0; s < 2; s++) {
      const p1Inp = s === 0
        ? inp
        : { x: inp.x, z: inp.z, impulseX: 0, impulseZ: 0 };
      stepMarble(p1, this.course, subDt, this.courseTime, p1Inp, events);

      if (rival) {
        // Rival skill scales smoothly across courses so races stay exciting!
        const skill = 0.72 + this.courseIndex * 0.045;
        const aiInp = computeAiInput(rival, this.course, this.enemies, this.courseTime, skill);
        stepMarble(rival, this.course, subDt, this.courseTime, aiInp, events);
        resolveMarbleCollision(p1, rival, events);
      }

      stepEnemies(this.enemies, this.marbles, this.course, subDt, this.courseTime, events);
    }

    // Process physics & gameplay events
    for (const ev of events) {
      if (ev.type === 'clack') {
        this.audio.playClack(ev.speed);
        this.renderer.spawnParticles('clack', ev.x, ev.y, ev.z);
        if (ev.speed > 3.5) this.input.rumble(0.35, 0.25, 85);
      } else if (ev.type === 'wall' && ev.marbleId === 'p1') {
        this.audio.playWallHit(ev.speed);
        if (ev.speed > 4.5) this.input.rumble(0.25, 0.15, 65);
      } else if (ev.type === 'land' && ev.marbleId === 'p1') {
        this.audio.playLand(ev.speed);
      } else if (ev.type === 'bumper') {
        this.audio.playBumper();
        this.renderer.flashBumper(ev.x, ev.z);
        this.renderer.spawnParticles('bumper', ev.x, ev.y, ev.z);
        if (ev.marbleId === 'p1') this.input.rumble(0.45, 0.3, 95);
      } else if (ev.type === 'catapult') {
        this.audio.playCatapult();
        this.renderer.triggerCatapult(ev.x, ev.z);
        this.renderer.spawnParticles('bumper', ev.x, ev.y, ev.z);
        if (ev.marbleId === 'p1') {
          this.showCallout('LAUNCH!', 'gold');
          this.input.rumble(0.5, 0.25, 140);
        }
      } else if (ev.type === 'dizzy' && ev.marbleId === 'p1') {
        this.audio.playDizzy();
        this.renderer.triggerShake(0.22, 0.25);
        this.showCallout('DIZZY!', 'warn');
        this.input.rumble(0.45, 0.45, 180);
      } else if (ev.type === 'checkpoint' && ev.marbleId === 'p1') {
        this.addScore(SCORE.CHECKPOINT_BONUS);
        this.audio.playCheckpoint();
        this.showCallout(`CHECKPOINT +${SCORE.CHECKPOINT_BONUS}`, 'cyan');
      } else if (ev.type === 'respawn' && ev.marbleId === 'p1') {
        this.audio.playRespawn();
        this.renderer.spawnParticles('respawn', ev.x, ev.y, ev.z);
      } else if (ev.type === 'death') {
        if (ev.marbleId === 'p1') {
          this.totalDeaths++;
          this.renderer.triggerShake(0.32, 0.3);
          this.input.rumble(0.7, 0.5, 220);
          if (ev.reason === 'shatter') {
            this.audio.playShatter();
            this.renderer.spawnParticles('shatter', ev.x, ev.y, ev.z);
            this.showCallout('SHATTERED!', 'danger');
          } else if (ev.reason === 'acid') {
            this.audio.playAcid();
            this.renderer.spawnParticles('acid', ev.x, ev.y, ev.z);
            this.showCallout('DISSOLVED!', 'danger');
          } else if (ev.reason === 'fall') {
            this.audio.playFall();
            this.showCallout('OUT OF BOUNDS!', 'danger');
          } else if (ev.reason === 'muncher') {
            this.audio.playMuncher();
            this.renderer.spawnParticles('shatter', ev.x, ev.y, ev.z);
            this.showCallout('CHOMPED!', 'danger');
          } else if (ev.reason === 'slinky') {
            this.audio.playSlinky();
            this.renderer.spawnParticles('shatter', ev.x, ev.y, ev.z);
            this.showCallout('SQUASHED!', 'danger');
          } else if (ev.reason === 'vacuum') {
            this.audio.playVacuum();
            this.showCallout('VACUUMED!', 'danger');
          }
        } else if (ev.marbleId === 'rival') {
          this.renderer.spawnParticles(ev.reason === 'acid' ? 'acid' : 'shatter', ev.x, ev.y, ev.z);
        }
      } else if (ev.type === 'goal') {
        if (ev.marbleId === 'rival' && p1.state !== 'finished') {
          this.rivalFinishedFirst = true;
          this.showCallout('RED MARBLE FINISHED!', 'warn');
        } else if (ev.marbleId === 'p1') {
          this._handleCourseClear(p1);
        }
      }
    }

    // Continuous rolling marble audio
    this.audio.updateRollHum(p1.speed, p1.grounded, p1.onIce, p1.state === 'active');

    this.renderer.render(this.course, this.marbles, this.enemies, this.courseTime, dt);
    this.syncHud();
  }

  _handleCourseClear(p1) {
    this.state = 'course_clear';
    this.stateTimer = 3.4;
    this.audio.stopMusic();
    this.audio.playGoalFanfare();
    this.renderer.spawnParticles('goal', p1.x, p1.y + 0.5, p1.z);
    this.input.rumble(0.4, 0.7, 260);

    const remSec = Math.ceil(this.timer);
    const timeBonus = remSec * SCORE.TIME_BONUS_PER_SEC;
    const courseBonus = this.course.palette.clearBonus;
    const cleanBonus = p1.deaths === 0 ? SCORE.CLEAN_RUN_BONUS : 0;
    const wonRival = this.mode === 'ai' && !this.rivalFinishedFirst;
    const rivalBonus = wonRival ? SCORE.RIVAL_WIN_BONUS : 0;
    if (wonRival) {
      this.timer = Math.min(SCORE.MAX_TIMER, this.timer + SCORE.RIVAL_WIN_TIME);
    }

    this.addScore(timeBonus + courseBonus + cleanBonus + rivalBonus);

    const nextIdx = this.courseIndex + 1;
    const nextCarry = nextIdx < COURSE_PALETTES.length
      ? Math.min(SCORE.MAX_TIMER, Math.ceil(this.timer) + COURSE_PALETTES[nextIdx].timeBonus)
      : 0;

    this.ui.showCourseClear({
      raceNum: this.courseIndex + 1,
      courseName: this.course.name,
      timeBonus,
      courseBonus,
      cleanBonus,
      rivalBonus,
      wonRival,
      nextCourseName: nextIdx < COURSE_PALETTES.length ? COURSE_PALETTES[nextIdx].name : null,
      nextCarry,
    });
    this.syncHud();
  }

  syncHud() {
    this.ui.updateHud({
      score: this.score,
      hiScore: this.hiScore,
      timer: this.timer,
      raceNum: this.courseIndex + 1,
      courseName: this.course.name,
      mode: this.mode,
      isPlaying: this.state === 'playing',
    });
  }
}
