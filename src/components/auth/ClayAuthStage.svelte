<script lang="ts">
  import { onMount, onDestroy, tick, untrack } from 'svelte';
  import gsap from 'gsap';
  import {
    ClayFramePlayer,
    detectReducedMotion,
    type ClayClipName,
    type ClayManifest,
    type PaperPoseBox,
  } from '../../lib/clay/ClayFramePlayer';
  import {
    checkOAuthCallback,
    evaluatePasswordStrength,
    getAuthenticatedRedirectIfActive,
    loginUser,
    registerUser,
    sendPasswordReset,
    signInWithGoogle,
    updateRecoveredPassword,
    verifyRecoveryAccess,
    type ClayAuthResult,
  } from '../../lib/clay/authService';
  import { getSupabaseClient } from '../../lib/supabase/client';
  import { getBatchYearOptions } from '../../lib/academicYear';

  interface Props {
    mode: 'register' | 'login' | 'reset';
    manifest: ClayManifest;
  }

  let { mode: initialMode, manifest }: Props = $props();
  let mode = $state<'register' | 'login' | 'reset'>(untrack(() => initialMode));
  let modeTransitioning = $state(false);

  let canvasEl: HTMLCanvasElement | null = $state(null);
  let canvasFrameEl: HTMLDivElement | null = $state(null);
  let paperCardEl: HTMLDivElement | null = $state(null);
  let paperFrontEl: HTMLDivElement | null = $state(null);
  let spineStubEl: HTMLDivElement | null = $state(null);
  let scrapsLayerEl: HTMLDivElement | null = $state(null);
  let accessStampEl: HTMLDivElement | null = $state(null);
  let notFoundStampEl: HTMLDivElement | null = $state(null);

  let player: ClayFramePlayer | null = null;
  let activeTimeline: gsap.core.Timeline | null = null;
  let mediaQuery: MediaQueryList | null = null;

  let name = $state('');
  let batchYear = $state('');
  let email = $state('');
  const batchOptions = getBatchYearOptions();
  let password = $state('');
  let confirmPassword = $state('');
  let showPassword = $state(false);
  let showConfirmPassword = $state(false);
  let forgotMode = $state(false);

  let recoveryStatus = $state<'verifying' | 'verified' | 'invalid'>(
    untrack(() => (initialMode === 'reset' ? 'verifying' : 'verified')),
  );
  let recoveryMaskedEmail = $state('');
  let recoveryError = $state('');

  let nameError = $state('');
  let emailError = $state('');
  let passwordError = $state('');
  let confirmError = $state('');
  let serverError = $state('');
  let statusMessage = $state('');

  const strengthInfo = $derived(evaluatePasswordStrength(password));

  let isSubmitting = $state(false);
  let submitPhase = $state<'idle' | 'checking' | 'animating'>('idle');
  let sheetHidden = $state(false);
  let emailVerificationPending = $state(false);
  let verifiedEmailAddress = $state('');
  let clayReady = $state(false);

  function getInboxLink(addr: string): { href: string; external: boolean; label: string } {
    const domain = addr.trim().toLowerCase().split('@')[1] ?? '';
    if (domain === 'gmail.com' || domain === 'googlemail.com') {
      return { href: 'https://mail.google.com/', external: true, label: 'Open Gmail' };
    }
    if (domain === 'outlook.com' || domain === 'hotmail.com' || domain === 'live.com' || domain === 'msn.com') {
      return { href: 'https://outlook.live.com/mail/', external: true, label: 'Open Outlook' };
    }
    if (domain === 'yahoo.com' || domain === 'ymail.com') {
      return { href: 'https://mail.yahoo.com/', external: true, label: 'Open Yahoo Mail' };
    }
    if (domain === 'proton.me' || domain === 'protonmail.com') {
      return { href: 'https://mail.proton.me/', external: true, label: 'Open Proton Mail' };
    }
    return { href: 'mailto:', external: false, label: 'Open mail app' };
  }
  let showAccessStamp = $state(false);
  let showNotFoundStamp = $state(false);
  let reducedMotion = $state(false);
  const mobileAnimating = $derived(isSubmitting || showAccessStamp || showNotFoundStamp);

  const scrapSpecs = [
    { top: 18, delay: 0.02, dx: -14, dy: 82, rot: -115, w: 7, h: 5 },
    { top: 34, delay: 0.06, dx: 10, dy: 112, rot: 138, w: 6, h: 6 },
    { top: 49, delay: 0.04, dx: -18, dy: 96, rot: -84, w: 8, h: 4 },
    { top: 64, delay: 0.09, dx: 12, dy: 128, rot: 162, w: 5, h: 6 },
    { top: 79, delay: 0.05, dx: -10, dy: 104, rot: -140, w: 7, h: 5 },
    { top: 88, delay: 0.11, dx: 8, dy: 118, rot: 95, w: 6, h: 4 },
  ];

  // Serrated perforation edge along left side (0..1000 viewBox height)
  const toothCount = 34;
  const toothH = 1000 / toothCount;
  const jaggedLeftPath = (() => {
    const pts: string[] = ['M 36,0', 'L 1000,0', 'L 1000,1000', 'L 36,1000'];
    for (let i = toothCount; i >= 1; i--) {
      const yBottom = i * toothH;
      const yMid = (i - 0.5) * toothH;
      const xNotch = i % 3 === 0 ? 12 : i % 2 === 0 ? 18 : 24;
      pts.push(`L ${xNotch.toFixed(1)},${yMid.toFixed(1)}`);
      pts.push(`L 36,${(yBottom - toothH).toFixed(1)}`);
    }
    pts.push('Z');
    return pts.join(' ');
  })();

  const stampPose = $derived(
    manifest.lookupStampPose?.normalized ?? {
      x: 0.3121,
      y: 0.2784,
      width: 0.1168,
      height: 0.098,
      cx: 0.3701,
      cy: 0.327,
      rotation: -19.65,
    },
  );

  function computeCanvasPoseTransform(poseNorm: PaperPoseBox) {
    if (!canvasEl || !paperCardEl) {
      return { x: 0, y: 0, scale: 0.4, rotation: poseNorm.rotation };
    }

    const prevTransform = paperCardEl.style.transform;
    paperCardEl.style.transform = 'none';
    const cardRect = paperCardEl.getBoundingClientRect();
    paperCardEl.style.transform = prevTransform;

    const canvasRect = canvasEl.getBoundingClientRect();
    const targetCx = canvasRect.left + (poseNorm.x + poseNorm.width * 0.5) * canvasRect.width;
    const targetCy = canvasRect.top + (poseNorm.y + poseNorm.height * 0.5) * canvasRect.height;

    const cardCx = cardRect.left + cardRect.width * 0.5;
    const cardCy = cardRect.top + cardRect.height * 0.5;

    const rad = (Math.abs(poseNorm.rotation) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    const rotatedBaseH = cardRect.height * cos + cardRect.width * sin;
    const targetBboxH = poseNorm.height * canvasRect.height;
    const scale = rotatedBaseH > 0 ? targetBboxH / rotatedBaseH : 0.4;

    return {
      x: targetCx - cardCx,
      y: targetCy - cardCy,
      scale,
      rotation: poseNorm.rotation,
    };
  }

  function validateInputs(): boolean {
    let valid = true;
    nameError = '';
    emailError = '';
    passwordError = '';
    confirmError = '';
    serverError = '';

    if (mode === 'reset') {
      if (recoveryStatus !== 'verified') {
        serverError = 'Recovery session is not verified.';
        return false;
      }
      if (!strengthInfo.valid) {
        passwordError = 'Use at least 10 characters with mixed case, digits, or symbols.';
        valid = false;
      }
      if (confirmPassword !== password) {
        confirmError = 'Passwords do not match.';
        valid = false;
      }
      return valid;
    }

    const trimmedEmail = email.trim();

    if (mode === 'register' && !forgotMode) {
      if (name.trim().length < 2) {
        nameError = 'Please enter your name (at least 2 characters).';
        valid = false;
      }
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      emailError = 'Please enter a valid email address.';
      valid = false;
    }

    if (!forgotMode && password.length < 6) {
      passwordError = 'Password needs at least 6 characters.';
      valid = false;
    }

    return valid;
  }

  function focusFirstInvalid() {
    if (nameError) document.getElementById('auth-name')?.focus();
    else if (emailError) document.getElementById('auth-email')?.focus();
    else if (passwordError) document.getElementById('auth-password')?.focus();
    else if (confirmError) document.getElementById('auth-confirm-password')?.focus();
  }

  async function playAccessStampImpact() {
    showAccessStamp = true;
    await tick();

    if (!accessStampEl || reducedMotion) {
      if (accessStampEl) {
        gsap.fromTo(accessStampEl, { opacity: 0 }, { opacity: 1, duration: 0.18 });
      }
      return;
    }

    const tl = gsap.timeline();
    tl.fromTo(
      accessStampEl,
      { scale: 2.3, opacity: 0, filter: 'blur(1.5px)' },
      { scale: 1, opacity: 0.96, filter: 'blur(0px)', duration: 0.16, ease: 'power3.in' },
      0,
    );

    if (canvasFrameEl) {
      tl.to(canvasFrameEl, { x: -3, y: 2, duration: 0.045, ease: 'power1.out' }, 0.14)
        .to(canvasFrameEl, { x: 2.5, y: -1.5, duration: 0.05, ease: 'power1.inOut' })
        .to(canvasFrameEl, { x: -1, y: 1, duration: 0.045, ease: 'power1.inOut' })
        .to(canvasFrameEl, { x: 0, y: 0, duration: 0.06, ease: 'power2.out' });
    }

    await new Promise<void>((resolve) => {
      tl.eventCallback('onComplete', () => resolve());
    });
  }

  async function revealNotFoundStamp() {
    showNotFoundStamp = true;
    await tick();
    if (!notFoundStampEl) return;

    if (reducedMotion) {
      gsap.fromTo(notFoundStampEl, { opacity: 0 }, { opacity: 0.95, duration: 0.18 });
    } else {
      gsap.fromTo(
        notFoundStampEl,
        { scale: 1.9, opacity: 0, rotation: -12 },
        { scale: 1, opacity: 0.95, rotation: -7, duration: 0.2, ease: 'back.out(1.8)' },
      );
    }
  }

  function runErrorReturnAnimation(errMsg: string) {
    if (!paperCardEl || !player) {
      isSubmitting = false;
      sheetHidden = false;
      serverError = errMsg;
      if (mode === 'login') void revealNotFoundStamp();
      return;
    }

    // Gently return to idle pose before HTML sheet fades/flips back
    player.freeze('idle', 1);

    const errTarget = computeCanvasPoseTransform(manifest.paperPoseError.normalized);
    if (paperFrontEl) {
      gsap.set(paperFrontEl, { autoAlpha: 0 });
    }
    gsap.set(paperCardEl, {
      x: errTarget.x,
      y: errTarget.y,
      scale: errTarget.scale,
      rotation: errTarget.rotation,
      rotateY: 180,
      opacity: 1,
    });
    sheetHidden = false;

    const returnTl = gsap.timeline({
      onComplete: () => {
        if (paperFrontEl) {
          gsap.set(paperFrontEl, { clearProps: 'opacity,visibility' });
        }
        isSubmitting = false;
        submitPhase = 'idle';
        serverError = errMsg;
        if (mode === 'login') void revealNotFoundStamp();
        if (!reducedMotion) {
          player?.play('idle', { fps: manifest.idle.fps, loop: true, pingPong: true, crossfadeMs: 120 });
        }
      },
    });
    activeTimeline = returnTl;

    if (paperFrontEl) {
      // Unhide front form only once sheet flips back past 90deg edge-on
      returnTl.set(paperFrontEl, { autoAlpha: 1 }, 0.36);
    }

    returnTl.to(
      paperCardEl,
      {
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
        rotateY: 0,
        duration: 0.78,
        ease: 'power3.out',
      },
      0,
    );

    if (spineStubEl) {
      returnTl.to(spineStubEl, { opacity: 1, duration: 0.35, ease: 'power2.out' }, 0.35);
    }
  }

  async function handleForgotSubmit(e: SubmitEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    if (!validateInputs()) {
      focusFirstInvalid();
      return;
    }

    isSubmitting = true;
    serverError = '';
    statusMessage = '';
    const res = await sendPasswordReset(email);
    isSubmitting = false;

    if (res.ok) {
      statusMessage = res.message ?? 'Reset link sent. Check your inbox.';
    } else {
      serverError = res.message ?? "Couldn't send reset link right now.";
    }
  }

  async function runTearFlipLand(targetNorm: PaperPoseBox, durationScale = 1): Promise<void> {
    if (!paperCardEl || !player) return;

    const poseTarget = computeCanvasPoseTransform(targetNorm);
    const scrapEls = scrapsLayerEl
      ? Array.from(scrapsLayerEl.querySelectorAll<HTMLElement>('[data-scrap]'))
      : [];
    gsap.set(scrapEls, { opacity: 0, x: 0, y: 0, rotation: 0 });

    activeTimeline?.kill();
    const tl = gsap.timeline();
    activeTimeline = tl;

    if (paperFrontEl) {
      gsap.set(paperFrontEl, { autoAlpha: 1 });
    }

    // 1. Tear
    tl.to(
      paperCardEl,
      {
        x: 18,
        y: -24,
        rotation: -4,
        duration: 0.34 * durationScale,
        ease: 'power2.out',
      },
      0,
    );

    if (spineStubEl) {
      tl.to(spineStubEl, { opacity: 0, duration: 0.2 * durationScale, ease: 'power1.out' }, 0.16 * durationScale);
    }

    scrapEls.forEach((el, idx) => {
      const spec = scrapSpecs[idx];
      if (!spec) return;
      tl.fromTo(
        el,
        { opacity: 0.95, x: 0, y: 0, rotation: 0 },
        {
          opacity: 0,
          x: spec.dx,
          y: spec.dy,
          rotation: spec.rot,
          duration: 0.56 * durationScale,
          ease: 'power2.in',
        },
        spec.delay * durationScale,
      );
    });

    // 2. Flip
    tl.to(
      paperCardEl,
      {
        rotateY: 180,
        duration: 0.62 * durationScale,
        ease: 'power2.inOut',
      },
      0.26 * durationScale,
    );

    if (paperFrontEl) {
      // Lock the form face hidden at 90deg so the shrunk content never bleeds back on rotateY 90..180
      tl.set(paperFrontEl, { autoAlpha: 0 }, 0.57 * durationScale);
    }

    // 3. Land
    tl.to(
      paperCardEl,
      {
        x: poseTarget.x,
        y: poseTarget.y,
        scale: poseTarget.scale,
        rotation: poseTarget.rotation,
        duration: 0.66 * durationScale,
        ease: 'power3.inOut',
      },
      0.54 * durationScale,
    );

    await new Promise<void>((resolve) => {
      tl.eventCallback('onComplete', () => {
        requestAnimationFrame(() => resolve());
      });
    });
  }

  async function runVerifiedSuccessSequence(res: ClayAuthResult, stay: boolean): Promise<void> {
    submitPhase = 'animating';

    if (reducedMotion) {
      statusMessage = res.message ?? (mode === 'login' ? 'Access confirmed.' : 'Filed in!');
      if (res.requiresEmailVerification) {
        verifiedEmailAddress = email.trim();
        emailVerificationPending = true;
        sheetHidden = true;
        isSubmitting = false;
        submitPhase = 'idle';
        return;
      }
      if (mode === 'login' && player) {
        await player.preloadClip('lookup');
        player.freeze('lookup', manifest.lookup.frames);
        await playAccessStampImpact();
      }
      if (!stay) {
        window.location.assign(res.redirectTo ?? '/events');
      }
      return;
    }

    const forwardClip: ClayClipName = mode === 'login' ? 'lookup' : 'filing-a';
    const preloadForward = player
      ? player.preloadClip(forwardClip, player.getVariant(), 'full')
      : Promise.resolve();
    if (player && mode === 'register') {
      void player.preloadClip('filing-b', player.getVariant(), 'full');
    }

    let destinationReady = false;
    const prefetchTarget = res.redirectTo ?? '/events';
    const prefetchPromise = fetch(prefetchTarget.split('#')[0], { method: 'GET', credentials: 'same-origin' })
      .then((r) => {
        if (r.ok) destinationReady = true;
      })
      .catch(() => {});

    const targetPose =
      mode === 'login'
        ? (manifest.paperPoseLookup?.normalized ?? manifest.paperPoseStart.normalized)
        : manifest.paperPoseStart.normalized;

    await Promise.all([runTearFlipLand(targetPose, 1), preloadForward]);

    if (!player) return;

    const clipDone = new Promise<void>((resolve) => {
      player?.play(forwardClip, {
        fps: manifest[forwardClip].fps,
        crossfadeMs: 90,
        onComplete: () => resolve(),
      });
    });

    if (paperCardEl) {
      gsap.to(paperCardEl, {
        opacity: 0,
        duration: 0.09,
        ease: 'none',
        onComplete: () => {
          sheetHidden = true;
        },
      });
    } else {
      sheetHidden = true;
    }

    await clipDone;
    statusMessage = res.message ?? 'Confirmed!';

    if (res.requiresEmailVerification) {
      verifiedEmailAddress = email.trim();
      player.play('filing-b', {
        fps: manifest['filing-b'].fps,
        crossfadeMs: 120,
        onComplete: () => {
          emailVerificationPending = true;
          isSubmitting = false;
          submitPhase = 'idle';
        },
      });
      return;
    }

    const targetUrl = res.redirectTo ?? '/events';

    if (mode === 'login') {
      player.freeze('lookup', manifest.lookup.frames);
      await playAccessStampImpact();
      await new Promise<void>((r) => setTimeout(r, 260));
      if (!stay) {
        window.location.assign(targetUrl);
      }
    } else {
      let redirected = false;
      const doRedirect = () => {
        if (redirected || stay) return;
        redirected = true;
        window.location.assign(targetUrl);
      };

      player.play('filing-b', {
        fps: manifest['filing-b'].fps,
        crossfadeMs: 120,
        onComplete: () => doRedirect(),
      });

      void prefetchPromise.then(() => {
        if (destinationReady) {
          requestAnimationFrame(() => doRedirect());
        }
      });
    }
  }

  async function runRejectionSequence(errMsg: string): Promise<void> {
    submitPhase = 'animating';

    if (reducedMotion || !paperCardEl || !player) {
      isSubmitting = false;
      submitPhase = 'idle';
      serverError = errMsg;
      if (mode === 'login') await revealNotFoundStamp();
      return;
    }

    // Never play lookup or filing-a blindly on invalid auth; go straight to snappy error clip
    void player.preloadClip('error', player.getVariant(), 'full');
    await runTearFlipLand(manifest.paperPoseError.normalized, 0.52);

    const errDone = new Promise<void>((resolve) => {
      player?.play('error', {
        fps: manifest.error.fps,
        crossfadeMs: 90,
        onComplete: () => resolve(),
      });
    });

    gsap.to(paperCardEl, {
      opacity: 0,
      duration: 0.08,
      ease: 'none',
      onComplete: () => {
        sheetHidden = true;
      },
    });

    await errDone;
    runErrorReturnAnimation(errMsg);
  }

  async function handleSubmit(e: SubmitEvent) {
    if (forgotMode) {
      await handleForgotSubmit(e);
      return;
    }
    e.preventDefault();
    if (isSubmitting) return;
    if (mode === 'reset' && recoveryStatus !== 'verified') return;
    if (!validateInputs()) {
      focusFirstInvalid();
      return;
    }

    isSubmitting = true;
    submitPhase = 'checking';
    statusMessage = '';
    serverError = '';
    showAccessStamp = false;
    showNotFoundStamp = false;

    const stay =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('stayOnSuccess') === '1';

    // Check registration / password / recovery FIRST before triggering clay submit animation
    const res: ClayAuthResult =
      mode === 'reset'
        ? await updateRecoveredPassword(password)
        : mode === 'login'
          ? await loginUser({ email, password })
          : await registerUser({ name, email, password, year: batchYear });

    if (res.ok) {
      if (mode === 'reset') {
        password = '';
        confirmPassword = '';
      }
      await runVerifiedSuccessSequence(res, stay);
    } else {
      await runRejectionSequence(
        res.message ??
          (mode === 'reset'
            ? 'Unable to update password. Request a fresh link.'
            : mode === 'login'
              ? 'Incorrect password or account not registered yet.'
              : "Couldn't file that, try again"),
      );
    }
  }

  async function handleGoogleAuth() {
    if (isSubmitting) return;
    isSubmitting = true;
    serverError = '';
    statusMessage = '';
    const res = await signInWithGoogle();
    if (!res.ok) {
      isSubmitting = false;
      serverError = res.message ?? 'Google Sign-In failed.';
    }
  }

  function switchAuthMode(
    targetMode: 'register' | 'login',
    e?: Event,
    pushHistory = true,
  ) {
    e?.preventDefault();
    if (isSubmitting || modeTransitioning) return;

    if (targetMode === mode) {
      if (forgotMode) toggleForgot(false);
      return;
    }

    const basePath = targetMode === 'login' ? '/login' : '/register';
    const currentSearch = typeof window !== 'undefined' ? window.location.search : '';
    const targetPath = `${basePath}${currentSearch}`;

    if (pushHistory && typeof window !== 'undefined') {
      window.history.pushState({ authMode: targetMode }, '', targetPath);
    }
    if (typeof document !== 'undefined') {
      document.title =
        targetMode === 'login'
          ? 'Login — Emerging Technologies Club'
          : 'Register — Emerging Technologies Club';
    }

    const applyModeSwap = () => {
      forgotMode = false;
      emailVerificationPending = false;
      statusMessage = '';
      nameError = '';
      emailError = '';
      passwordError = '';
      serverError = '';
      showPassword = false;
      mode = targetMode;
    };

    if (reducedMotion || !paperCardEl) {
      applyModeSwap();
      return;
    }

    modeTransitioning = true;
    activeTimeline?.kill();
    const tl = gsap.timeline({
      onComplete: () => {
        modeTransitioning = false;
      },
    });
    activeTimeline = tl;

    tl.to(paperCardEl, {
      x: targetMode === 'register' ? -24 : 24,
      rotateY: targetMode === 'register' ? -12 : 12,
      opacity: 0,
      duration: 0.14,
      ease: 'power2.in',
      onComplete: () => {
        applyModeSwap();
      },
    }).fromTo(
      paperCardEl,
      {
        x: targetMode === 'register' ? 24 : -24,
        rotateY: targetMode === 'register' ? 12 : -12,
        opacity: 0,
      },
      {
        x: 0,
        rotateY: 0,
        opacity: 1,
        duration: 0.2,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      },
    );
  }

  function enterForgotMode() {
    if (isSubmitting) return;
    forgotMode = true;
    serverError = '';
    statusMessage = '';
    passwordError = '';
    nameError = '';
    showNotFoundStamp = false;
  }

  function exitForgotMode() {
    if (isSubmitting) return;
    forgotMode = false;
    serverError = '';
    statusMessage = '';
    emailError = '';
  }

  function onResize() {
    player?.refreshViewportVariant();
  }

  onMount(async () => {
    reducedMotion = detectReducedMotion();
    mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotionChange = () => {
      reducedMotion = detectReducedMotion();
      if (reducedMotion && player) {
        player.freeze('idle', 1);
      }
    };
    mediaQuery.addEventListener('change', onMotionChange);

    // Quick page-turn entrance when arriving from sibling auth route
    const params = new URLSearchParams(window.location.search);
    if (params.get('turned') === '1' && paperCardEl && !reducedMotion) {
      gsap.fromTo(
        paperCardEl,
        { x: 46, rotateY: 12, opacity: 0 },
        { x: 0, rotateY: 0, opacity: 1, duration: 0.34, ease: 'power2.out' },
      );
      params.delete('turned');
      const cleanQuery = params.toString();
      const nextUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}`;
      window.history.replaceState({}, '', nextUrl);
    }

    if (mode !== 'reset') {
      getSupabaseClient();
    }
    if (mode === 'login' || mode === 'reset') {
      void document.fonts.load('400 12px "Special Elite"');
    }

    const stay = params.get('stayOnSuccess') === '1';
    const recoveryPromise = mode === 'reset' ? verifyRecoveryAccess() : null;

    if (canvasEl) {
      player = new ClayFramePlayer(canvasEl, manifest);
      await player.preloadClip('idle');
      clayReady = true;
      if (reducedMotion) {
        player.freeze('idle', 1);
      } else {
        player.play('idle', { fps: manifest.idle.fps, loop: true, pingPong: true });
      }
    }

    if (recoveryPromise) {
      const recovery = await recoveryPromise;
      if (recovery.ok) {
        recoveryStatus = 'verified';
        recoveryMaskedEmail = recovery.maskedEmail ?? 'your account';
      } else {
        recoveryStatus = 'invalid';
        recoveryError =
          recovery.errorMessage ?? 'This recovery link is missing, expired, or invalid.';
        await tick();
        void revealNotFoundStamp();
      }
    }

    if (!canvasEl) return;

    if (mode === 'reset') {
      if (recoveryStatus === 'verified') {
        player.preloadSequence(['filing-a', 'filing-b', 'error']);
      }
    } else {
      if (mode === 'login' && params.get('forgot') === '1') {
        forgotMode = true;
        params.delete('forgot');
        const cleanedForgot = params.toString();
        window.history.replaceState(
          {},
          '',
          `${window.location.pathname}${cleanedForgot ? `?${cleanedForgot}` : ''}`,
        );
      }

      // Handle returning from Google OAuth (?oauth=callback): show full clay animation BEFORE entering site
      const mockOAuth = params.get('mockOAuth');
      const oauthStatus =
        mockOAuth === 'success'
          ? {
              isCallback: true,
              ok: true,
              name: 'Ada Lovelace',
              email: 'ada@mvgrce.edu.in',
              redirectTo: '/events',
            }
          : await checkOAuthCallback();

      if (oauthStatus.isCallback) {
        // Clean OAuth callback query params from bar while preserving test params if any
        params.delete('oauth');
        params.delete('code');
        params.delete('error');
        params.delete('error_description');
        params.delete('mockOAuth');
        const cleaned = params.toString();
        window.history.replaceState({}, '', `${window.location.pathname}${cleaned ? `?${cleaned}` : ''}`);

        if (oauthStatus.ok) {
          name = oauthStatus.name ?? 'Member';
          email = oauthStatus.email ?? '';
          password = '••••••••';
          isSubmitting = true;
          submitPhase = 'animating';
          await tick();
          await new Promise<void>((r) => setTimeout(r, 240));
          await runVerifiedSuccessSequence(
            {
              ok: true,
              redirectTo: oauthStatus.redirectTo ?? '/events',
              message:
                mode === 'login'
                  ? `Welcome back, ${name}!`
                  : `Filed in! Welcome, ${name}.`,
            },
            stay,
          );
        } else {
          serverError = oauthStatus.errorMessage ?? 'Google sign-in failed.';
        }
      } else {
        const activeDest = await getAuthenticatedRedirectIfActive();
        if (activeDest) {
          window.location.replace(activeDest);
          return;
        }
        // Background preload other clips only after initial interactive paint
        player.preloadSequence(
          mode === 'login' ? ['lookup', 'error', 'filing-a', 'filing-b'] : ['filing-a', 'filing-b', 'error', 'lookup'],
        );
      }
    }

    window.addEventListener('resize', onResize, { passive: true });
    const onPopState = () => {
      if (mode === 'reset') return;
      const nextMode: 'register' | 'login' = window.location.pathname.includes('register')
        ? 'register'
        : 'login';
      if (nextMode !== mode) {
        switchAuthMode(nextMode, undefined, false);
      }
    };
    window.addEventListener('popstate', onPopState);

    const onHashChange = () => {
      if (mode !== 'reset') return;
      if (!window.location.hash && !window.location.search) return;
      recoveryStatus = 'verifying';
      showNotFoundStamp = false;
      void verifyRecoveryAccess().then(async (recovery) => {
        if (recovery.ok) {
          recoveryStatus = 'verified';
          recoveryMaskedEmail = recovery.maskedEmail ?? 'your account';
        } else {
          recoveryStatus = 'invalid';
          recoveryError =
            recovery.errorMessage ?? 'This recovery link is missing, expired, or invalid.';
          await tick();
          void revealNotFoundStamp();
        }
      });
    };
    window.addEventListener('hashchange', onHashChange);

    let focusTimer: number | null = null;
    const onFocusIn = (ev: FocusEvent) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      const tag = target.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return;
      if (window.innerWidth >= 768) return;
      if (focusTimer) window.clearTimeout(focusTimer);
      focusTimer = window.setTimeout(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 240);
    };
    document.addEventListener('focusin', onFocusIn);

    (window as unknown as Record<string, unknown>).__clayRegisterDebug = {
      seekTimeline: (sec: number) => {
        activeTimeline?.pause(sec);
      },
      freezeFrame: (clip: ClayClipName, frame: number) => {
        player?.freeze(clip, frame);
      },
      getPlayer: () => player,
      getPaperPoseTransform: (key: 'paperPoseStart' | 'paperPoseError' | 'paperPoseLookup') => {
        const box =
          key === 'paperPoseLookup'
            ? (manifest.paperPoseLookup?.normalized ?? manifest.paperPoseStart.normalized)
            : manifest[key].normalized;
        return computeCanvasPoseTransform(box);
      },
      triggerAccessStamp: () => playAccessStampImpact(),
      isReducedMotion: () => reducedMotion,
    };

    return () => {
      mediaQuery?.removeEventListener('change', onMotionChange);
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('hashchange', onHashChange);
      document.removeEventListener('focusin', onFocusIn);
      if (focusTimer) window.clearTimeout(focusTimer);
    };
  });

  onDestroy(() => {
    activeTimeline?.kill();
    player?.destroy();
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', onResize);
    }
  });
</script>

<!-- Hidden inline SVG mask punching left perforated teeth + two round holes -->
<svg width="0" height="0" class="hidden-mask-defs" aria-hidden="true">
  <defs>
    <mask id="clay-sheet-mask" maskUnits="objectBoundingBox" maskContentUnits="objectBoundingBox">
      <rect x="0" y="0" width="1" height="1" fill="black" />
      <g transform="scale(0.001 0.001)">
        <path d={jaggedLeftPath} fill="white" />
        <circle cx="135" cy="245" r="24" fill="black" />
        <circle cx="135" cy="765" r="24" fill="black" />
      </g>
    </mask>
  </defs>
</svg>

<section class="register-stage" style={`background-color: ${manifest.backgroundHex};`}>
  <header class="auth-sticky-bar" style={`background-color: ${manifest.backgroundHex};`}>
    <a href="/" class="home-crumb">
      <span aria-hidden="true">←</span>
      <span>Emerging Technologies Club</span>
    </a>
  </header>
  <div class="register-grid" class:mobile-anim-active={mobileAnimating}>
    <!-- Clay scene stage (hidden on mobile until submit so paper form has full room) -->
    <div class="canvas-stage-col">
      <div bind:this={canvasFrameEl} class="canvas-frame">
        {#if !clayReady}
          <div
            aria-label="Loading animation"
            role="status"
            class="clay-loader-wrap"
            style={`aspect-ratio: ${manifest.idle.width} / ${manifest.idle.height};`}
          >
            <span class="clay-spinner" aria-hidden="true"></span>
          </div>
        {/if}
        <canvas
          bind:this={canvasEl}
          class="clay-canvas"
          class:clay-canvas-ready={clayReady}
          style={`aspect-ratio: ${manifest.idle.width} / ${manifest.idle.height}; background-color: ${manifest.backgroundHex};`}
          aria-label="Interactive clay hand holding a yellow folder"
        ></canvas>

        {#if showAccessStamp && mode === 'login'}
          <div
            bind:this={accessStampEl}
            aria-hidden="true"
            class="access-stamp-overlay"
            style={`left: ${(stampPose.cx * 100).toFixed(2)}%; top: ${(stampPose.cy * 100).toFixed(2)}%; width: ${(stampPose.width * 100).toFixed(2)}%; height: ${(stampPose.height * 100).toFixed(2)}%; --stamp-rot: ${stampPose.rotation}deg;`}
          >
            <span class="access-stamp-text">ACCESS<br />CONFIRMED</span>
          </div>
        {/if}

        <div role="status" aria-live="polite" class="sr-only">
          {statusMessage}
        </div>

        {#if statusMessage && !forgotMode}
          <div aria-hidden="true" class="sketch-status-note hand-font">
            <svg aria-hidden="true" viewBox="0 0 360 76" preserveAspectRatio="none" class="sketch-note-svg">
              <defs>
                <pattern id="sketch-note-shade" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(-32)">
                  <rect width="14" height="14" fill="#f7f3e6" />
                  <path d="M0 4 L14 4 M3 10 L12 10" stroke="rgba(196, 166, 92, 0.14)" stroke-width="1.3" stroke-linecap="round" />
                </pattern>
              </defs>
              <!-- Soft hand-drawn pencil note box occupying upper empty canvas space -->
              <path
                d="M14 10 C 110 7, 250 11, 346 9 C 353 10, 354 38, 349 62 C 245 66, 112 63, 13 65 C 7 63, 7 34, 14 10 Z"
                fill="url(#sketch-note-shade)"
                opacity="0.94"
              />
              <path
                d="M14 10 C 110 7, 250 11, 346 9 C 353 10, 354 38, 349 62 C 245 66, 112 63, 13 65 C 7 63, 7 34, 14 10 Z"
                fill="none"
                stroke="rgba(76, 73, 84, 0.56)"
                stroke-width="1.6"
                stroke-linecap="round"
              />
              <path
                d="M18 13 C 122 10, 244 13, 343 12 C 349 14, 349 40, 346 59 C 240 62, 118 60, 17 62 C 11 59, 11 35, 18 13 Z"
                fill="none"
                stroke="rgba(76, 73, 84, 0.28)"
                stroke-width="1"
                stroke-linecap="round"
              />
              <!-- Delicate stray pencil ticks -->
              <path
                d="M28 8 l4 -4 M176 7 l5 -3 M324 8 l4 -4 M44 67 l4 4 M306 66 l5 4"
                stroke="rgba(76, 73, 84, 0.36)"
                stroke-width="1"
                stroke-linecap="round"
              />
            </svg>
            <p class="sketch-note-text">{statusMessage}</p>
          </div>
        {/if}
      </div>
    </div>

    <!-- Binder sheet form stage -->
    <div class="paper-stage-col">
      <div class="paper-slot">
        <!-- Static left perforated notebook spine stub -->
        <div bind:this={spineStubEl} aria-hidden="true" class="spine-stub">
          <svg viewBox="0 0 24 1000" preserveAspectRatio="none" class="spine-svg">
            <path
              d="M 2,8 Q 14,4 16,12 L 10,42 L 18,70 L 9,98 L 19,128 L 10,160 L 18,190 L 9,220 L 18,252 L 10,284 L 18,314 L 10,348 L 18,382 L 9,414 L 18,448 L 10,480 L 18,512 L 10,546 L 18,580 L 9,612 L 18,646 L 10,680 L 18,712 L 10,746 L 18,780 L 10,814 L 18,848 L 10,882 L 18,916 L 10,950 L 16,988 Q 12,996 2,994 Z"
              fill="#DFD9CC"
            />
          </svg>
        </div>

        <!-- Paper scraps falling during tear -->
        <div bind:this={scrapsLayerEl} aria-hidden="true" class="scraps-layer">
          {#each scrapSpecs as scrap}
            <span
              data-scrap
              class="scrap-bit"
              style={`top: ${scrap.top}%; width: ${scrap.w}px; height: ${scrap.h}px;`}
            ></span>
          {/each}
        </div>

        {#if emailVerificationPending}
          {@const inbox = getInboxLink(verifiedEmailAddress)}
          <div class="verify-mail-card etc-mask-reveal" role="status" aria-live="polite">
            <div class="verify-mail-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" class="h-6 w-6">
                <rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" stroke-width="1.6" />
                <path d="m4.5 7 7.5 5.5L19.5 7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </div>
            <h1 class="verify-mail-title">Check your email</h1>
            <p class="verify-mail-copy">
              We sent a confirmation link to
              {#if verifiedEmailAddress}
                <strong>{verifiedEmailAddress}</strong>.
              {:else}
                your inbox.
              {/if}
              Open your mail and tap the link to activate your account.
            </p>
            <div class="verify-mail-actions">
              <a
                href={inbox.href}
                target={inbox.external ? '_blank' : undefined}
                rel={inbox.external ? 'noopener noreferrer' : undefined}
                class="verify-mail-primary"
              >
                {inbox.label}
              </a>
              <a href="/login" class="verify-mail-secondary">
                Go to sign in
              </a>
            </div>
          </div>
        {/if}

        <!-- 3D Flipping Cream Binder Sheet -->
        <div
          bind:this={paperCardEl}
          class="paper-card"
          style={sheetHidden ? 'opacity: 0; pointer-events: none; visibility: hidden;' : ''}
        >
          <!-- FRONT FACE -->
          <div bind:this={paperFrontEl} class="paper-face paper-front">
            <div class="paper-surface paper-front-surface">
              <div aria-hidden="true" class="classmate-rules"></div>
              <div aria-hidden="true" class="classmate-margin"></div>
              <span aria-hidden="true" class="hole-rim hole-top"></span>
              <span aria-hidden="true" class="hole-rim hole-bot"></span>
              <div aria-hidden="true" class="center-crease"></div>

              {#if showNotFoundStamp && (mode === 'login' || (mode === 'reset' && recoveryStatus === 'invalid'))}
                <div bind:this={notFoundStampEl} aria-hidden="true" class="not-found-stamp">
                  {mode === 'reset' ? 'UNVERIFIED' : 'NOT FOUND'}
                </div>
              {/if}

              {#if mode === 'reset' && recoveryStatus !== 'verified'}
                <div class="sheet-form">
                  <div class="sheet-header">
                    <h1 class="sheet-title">
                      {recoveryStatus === 'verifying' ? 'Verifying link' : 'Invalid link'}
                    </h1>
                  </div>

                  <div class="sheet-fields">
                    {#if recoveryStatus === 'verifying'}
                      <p class="recovery-copy">
                        Checking your encrypted single-use recovery token…
                      </p>
                    {:else}
                      <p class="recovery-copy">
                        {recoveryError ||
                          'This password reset link is missing, expired, or has already been used.'}
                      </p>
                    {/if}
                  </div>

                  <div class="sheet-footer">
                    {#if recoveryStatus === 'invalid'}
                      <a href="/login?forgot=1" class="sketch-primary-btn" style="text-decoration: none;">
                        <svg aria-hidden="true" viewBox="0 0 300 56" preserveAspectRatio="none" class="sketch-bg-svg">
                          <defs>
                            <pattern id="sketch-hatch-dark-recovery" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)">
                              <rect width="12" height="12" fill="#2d2b32" />
                              <path d="M0 2 L12 2 M2 6 L12 6 M0 10 L10 10" stroke="#18171c" stroke-width="1.6" stroke-linecap="round" />
                              <path d="M1 4 L9 4 M3 8 L12 8" stroke="#47444e" stroke-width="1.1" stroke-linecap="round" />
                            </pattern>
                          </defs>
                          <path
                            d="M18 6 l4 -4 M36 5 l5 -3 M72 5 l4 -3 M114 4 l5 -3 M158 5 l4 -3 M204 4 l5 -3 M246 5 l4 -3 M276 7 l5 -3 M22 50 l4 4 M64 51 l5 3 M122 51 l4 4 M176 51 l5 3 M234 50 l4 4 M274 50 l5 3"
                            stroke="#2b2a33"
                            stroke-width="1.05"
                            stroke-linecap="round"
                            opacity="0.72"
                          />
                          <rect x="6" y="5" width="288" height="46" rx="13" fill="url(#sketch-hatch-dark-recovery)" />
                          <path
                            d="M19 5 Q 150 3.8, 281 5.2 Q 294 5.5, 294 28 Q 293.5 50.5, 280 50.8 Q 150 51.8, 19 50.6 Q 5.8 50.2, 6 28 Q 6.2 5.4, 19 5 Z"
                            fill="none"
                            stroke="#1c1b21"
                            stroke-width="1.8"
                            stroke-linejoin="round"
                          />
                        </svg>
                        <span class="sketch-primary-label">Request new link</span>
                      </a>
                    {/if}

                    <div class="switch-row">
                      <a href="/login" class="switch-link">Back to Login</a>
                    </div>
                  </div>
                </div>
              {:else}
              <form novalidate onsubmit={handleSubmit} class="sheet-form">
                <div class="sheet-header">
                  {#if !forgotMode && mode !== 'reset'}
                    <div class="sheet-tabs" role="tablist" aria-label="Authentication mode">
                      <a
                        href="/login"
                        role="tab"
                        aria-selected={mode === 'login'}
                        class="sheet-tab"
                        class:is-active={mode === 'login'}
                        onclick={(e) => switchAuthMode('login', e)}
                      >
                        Login
                      </a>
                      <a
                        href="/register"
                        role="tab"
                        aria-selected={mode === 'register'}
                        class="sheet-tab"
                        class:is-active={mode === 'register'}
                        onclick={(e) => switchAuthMode('register', e)}
                      >
                        Register
                      </a>
                    </div>
                  {/if}

                  {#if mode === 'reset'}
                    <h1 class="sheet-title">Set new password</h1>
                    {#if recoveryMaskedEmail}
                      <p class="recovery-account-note">Account: {recoveryMaskedEmail}</p>
                    {/if}
                  {:else if forgotMode}
                    <h1 class="sheet-title">Reset password</h1>
                  {:else if mode === 'login'}
                    <h1 class="sheet-title">Login</h1>
                  {:else}
                    <h1 class="sheet-title">Register</h1>
                  {/if}
                </div>

                <div class="sheet-fields">
                  {#if mode === 'register' && !forgotMode}
                    <div class="field-group">
                      <label for="auth-name" class="field-label">Name</label>
                      <input
                        id="auth-name"
                        name="name"
                        type="text"
                        autocomplete="name"
                        required
                        disabled={isSubmitting}
                        bind:value={name}
                        aria-invalid={Boolean(nameError)}
                        aria-describedby="auth-name-err"
                        placeholder="Enter your full name"
                        class="handwriting-input hand-font"
                      />
                      <svg aria-hidden="true" viewBox="0 0 260 10" preserveAspectRatio="none" class="field-underline" fill="none">
                        <path d="M 2 6 Q 65 2, 130 5.5 T 258 4.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
                      </svg>
                      <p id="auth-name-err" class="field-error">{nameError}</p>
                    </div>

                    <!-- Batch / Academic Year -->
                    <div class="field-group">
                      <label for="auth-batch" class="field-label">Batch year</label>
                      <select
                        id="auth-batch"
                        name="batchYear"
                        disabled={isSubmitting}
                        bind:value={batchYear}
                        class="handwriting-input batch-select bg-transparent"
                      >
                        <option value="">Select batch (e.g. 2024 → 3rd Year)</option>
                        {#each batchOptions as opt (opt.value)}
                          <option value={opt.value}>{opt.label}</option>
                        {/each}
                      </select>
                      <svg aria-hidden="true" viewBox="0 0 260 10" preserveAspectRatio="none" class="field-underline" fill="none">
                        <path d="M 2 5.5 Q 90 3, 175 6 T 258 4.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
                      </svg>
                    </div>
                  {/if}

                  {#if mode !== 'reset'}
                    <!-- Email -->
                    <div class="field-group">
                      <label for="auth-email" class="field-label">Email</label>
                      <input
                        id="auth-email"
                        name="email"
                        type="email"
                        autocomplete="email"
                        required
                        disabled={isSubmitting}
                        bind:value={email}
                        aria-invalid={Boolean(emailError)}
                        aria-describedby="auth-email-err"
                        placeholder="Enter your email id"
                        class="handwriting-input hand-font"
                      />
                      <svg aria-hidden="true" viewBox="0 0 260 10" preserveAspectRatio="none" class="field-underline" fill="none">
                        <path d="M 2 4.5 Q 85 8, 165 4 T 258 6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
                      </svg>
                      <p id="auth-email-err" class="field-error">{emailError}</p>
                    </div>
                  {/if}

                  {#if !forgotMode}
                    <div class="field-group">
                      <div class="label-row">
                        <label for="auth-password" class="field-label">
                          {mode === 'reset' ? 'New password' : 'Password'}
                        </label>
                        {#if mode === 'login'}
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onclick={enterForgotMode}
                            class="inline-link"
                          >
                            Forgot password?
                          </button>
                        {/if}
                      </div>
                      <div class="pw-row">
                        <input
                          id="auth-password"
                          name="password"
                          type={showPassword ? 'text' : 'password'}
                          autocomplete={mode === 'login' ? 'current-password' : 'new-password'}
                          required
                          disabled={isSubmitting}
                          bind:value={password}
                          aria-invalid={Boolean(passwordError)}
                          aria-describedby="auth-password-err"
                          placeholder={mode === 'reset' ? '10+ chars, mixed & strong' : 'Enter your password'}
                          data-masked={!showPassword}
                          data-has-value={password.length > 0}
                          class="handwriting-input pw-input"
                        />
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onclick={() => (showPassword = !showPassword)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          aria-pressed={showPassword}
                          class="pw-toggle"
                        >
                          <svg
                            aria-hidden={!showPassword}
                            viewBox="0 0 24 24"
                            class="pw-icon etc-icon-swap"
                            data-active={showPassword ? 'true' : 'false'}
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.8"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          >
                            <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-6.5 0-10-8-10-8a18.5 18.5 0 0 1 5.06-6.94" />
                            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c6.5 0 10 8 10 8a18.5 18.5 0 0 1-2.16 3.19" />
                            <line x1="2" y1="2" x2="22" y2="22" />
                          </svg>
                          <svg
                            aria-hidden={showPassword}
                            viewBox="0 0 24 24"
                            class="pw-icon etc-icon-swap"
                            data-active={!showPassword ? 'true' : 'false'}
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.8"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          >
                            <path d="M2 12s3.5-8 10-8 10 8 10 8-3.5 8-10 8-10-8-10-8Z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        </button>
                      </div>
                      <svg aria-hidden="true" viewBox="0 0 260 10" preserveAspectRatio="none" class="field-underline" fill="none">
                        <path d="M 2 5.5 Q 70 3, 145 6 T 258 4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
                      </svg>
                      {#if mode === 'reset'}
                        <div class="strength-row" aria-live="polite">
                          <div class="strength-bars">
                            {#each [1, 2, 3, 4] as level}
                              <span
                                class="strength-bar"
                                data-level={strengthInfo.score >= level ? String(strengthInfo.score) : '0'}
                              ></span>
                            {/each}
                          </div>
                          <span class="strength-label">{password.length > 0 ? strengthInfo.label : 'Min 10 chars'}</span>
                        </div>
                      {/if}
                      <p id="auth-password-err" class="field-error">{passwordError}</p>
                    </div>

                    {#if mode === 'reset'}
                      <div class="field-group">
                        <label for="auth-confirm-password" class="field-label">Confirm password</label>
                        <div class="pw-row">
                          <input
                            id="auth-confirm-password"
                            name="confirmPassword"
                            type={showConfirmPassword ? 'text' : 'password'}
                            autocomplete="new-password"
                            required
                            disabled={isSubmitting}
                            bind:value={confirmPassword}
                            aria-invalid={Boolean(confirmError)}
                            aria-describedby="auth-confirm-err"
                            placeholder="Re-enter your new password"
                            data-masked={!showConfirmPassword}
                            data-has-value={confirmPassword.length > 0}
                            class="handwriting-input pw-input"
                          />
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onclick={() => (showConfirmPassword = !showConfirmPassword)}
                            aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                            aria-pressed={showConfirmPassword}
                            class="pw-toggle"
                          >
                            <svg
                              aria-hidden={!showConfirmPassword}
                              viewBox="0 0 24 24"
                              class="pw-icon etc-icon-swap"
                              data-active={showConfirmPassword ? 'true' : 'false'}
                              fill="none"
                              stroke="currentColor"
                              stroke-width="1.8"
                              stroke-linecap="round"
                              stroke-linejoin="round"
                            >
                              <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-6.5 0-10-8-10-8a18.5 18.5 0 0 1 5.06-6.94" />
                              <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c6.5 0 10 8 10 8a18.5 18.5 0 0 1-2.16 3.19" />
                              <line x1="2" y1="2" x2="22" y2="22" />
                            </svg>
                            <svg
                              aria-hidden={showConfirmPassword}
                              viewBox="0 0 24 24"
                              class="pw-icon etc-icon-swap"
                              data-active={!showConfirmPassword ? 'true' : 'false'}
                              fill="none"
                              stroke="currentColor"
                              stroke-width="1.8"
                              stroke-linecap="round"
                              stroke-linejoin="round"
                            >
                              <path d="M2 12s3.5-8 10-8 10 8 10 8-3.5 8-10 8-10-8-10-8Z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                          </button>
                        </div>
                        <svg aria-hidden="true" viewBox="0 0 260 10" preserveAspectRatio="none" class="field-underline" fill="none">
                          <path d="M 2 5 Q 90 2.5, 165 6 T 258 4.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
                        </svg>
                        <p id="auth-confirm-err" class="field-error">{confirmError}</p>
                      </div>
                    {/if}
                  {:else if statusMessage}
                    <p class="forgot-confirm" role="status" aria-live="polite">
                      {statusMessage}
                    </p>
                  {/if}
                </div>

                <div class="sheet-footer">
                  <p role="alert" aria-live="assertive" class="server-error">
                    {serverError}
                  </p>

                  <button type="submit" disabled={isSubmitting} class="sketch-primary-btn">
                    <svg aria-hidden="true" viewBox="0 0 300 56" preserveAspectRatio="none" class="sketch-bg-svg">
                      <defs>
                        <pattern id="sketch-hatch-dark" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)">
                          <rect width="12" height="12" fill="#2d2b32" />
                          <path d="M0 2 L12 2 M2 6 L12 6 M0 10 L10 10" stroke="#18171c" stroke-width="1.6" stroke-linecap="round" />
                          <path d="M1 4 L9 4 M3 8 L12 8" stroke="#47444e" stroke-width="1.1" stroke-linecap="round" />
                        </pattern>
                      </defs>
                      <!-- Stray outside pencil shading ticks -->
                      <path
                        d="M18 6 l4 -4 M36 5 l5 -3 M72 5 l4 -3 M114 4 l5 -3 M158 5 l4 -3 M204 4 l5 -3 M246 5 l4 -3 M276 7 l5 -3 M22 50 l4 4 M64 51 l5 3 M122 51 l4 4 M176 51 l5 3 M234 50 l4 4 M274 50 l5 3"
                        stroke="#2b2a33"
                        stroke-width="1.05"
                        stroke-linecap="round"
                        opacity="0.72"
                      />
                      <rect x="6" y="5" width="288" height="46" rx="13" fill="url(#sketch-hatch-dark)" />
                      <!-- Sketchy double outer perimeter -->
                      <path
                        d="M19 5 Q 150 3.8, 281 5.2 Q 294 5.5, 294 28 Q 293.5 50.5, 280 50.8 Q 150 51.8, 19 50.6 Q 5.8 50.2, 6 28 Q 6.2 5.4, 19 5 Z"
                        fill="none"
                        stroke="#1c1b21"
                        stroke-width="1.8"
                        stroke-linejoin="round"
                      />
                      <path
                        d="M17 6.3 Q 152 5.2, 283 6.2 Q 292.6 6.8, 292.8 28 Q 292.2 49.4, 282 49.6 Q 148 50.5, 17 49.4 Q 7.2 49, 7.2 28 Q 7.4 6.8, 17 6.3 Z"
                        fill="none"
                        stroke="#2f2d36"
                        stroke-width="1"
                        opacity="0.85"
                      />
                    </svg>
                    <span class="sketch-primary-label">
                      {#if mode === 'reset'}
                        {isSubmitting ? 'Updating…' : 'Update password'}
                      {:else if forgotMode}
                        {isSubmitting ? 'Sending…' : 'Send reset link'}
                      {:else if submitPhase === 'checking'}
                        Checking…
                      {:else if mode === 'login'}
                        {isSubmitting ? 'Logging in…' : 'Login'}
                      {:else}
                        {isSubmitting ? 'Registering…' : 'Register'}
                      {/if}
                    </span>
                  </button>

                  {#if !forgotMode && mode !== 'reset'}
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onclick={handleGoogleAuth}
                      class="sketch-google-btn"
                    >
                      <svg aria-hidden="true" viewBox="0 0 300 50" preserveAspectRatio="none" class="sketch-bg-svg">
                        <defs>
                          <pattern id="sketch-hatch-light" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)">
                            <rect width="12" height="12" fill="#fbf9f3" />
                            <path d="M0 3 L12 3 M2 9 L11 9" stroke="rgba(43, 42, 51, 0.1)" stroke-width="1.2" stroke-linecap="round" />
                          </pattern>
                        </defs>
                        <path
                          d="M24 5 l3 -3 M88 4 l4 -2 M162 4 l3 -2 M238 5 l4 -3 M40 45 l3 3 M128 46 l4 3 M212 45 l3 3 M266 45 l4 3"
                          stroke="#3b3944"
                          stroke-width="0.95"
                          stroke-linecap="round"
                          opacity="0.58"
                        />
                        <rect x="6" y="4.5" width="288" height="41" rx="12" fill="url(#sketch-hatch-light)" />
                        <path
                          d="M18 4.5 Q 150 3.6, 282 4.8 Q 294 5.2, 294 25 Q 293.4 45, 281 45.4 Q 150 46.2, 18 45.2 Q 6 44.8, 6 25 Q 6.2 5, 18 4.5 Z"
                          fill="none"
                          stroke="#26252d"
                          stroke-width="1.6"
                        />
                        <path
                          d="M17 5.8 Q 152 4.9, 283 5.8 Q 292.4 6.3, 292.5 25 Q 292 43.8, 282 44.1 Q 148 44.8, 17 43.9 Q 7.4 43.5, 7.3 25 Q 7.5 6.3, 17 5.8 Z"
                          fill="none"
                          stroke="#4c4a57"
                          stroke-width="0.9"
                          opacity="0.72"
                        />
                      </svg>
                      <span class="sketch-google-inner">
                        <svg aria-hidden="true" viewBox="0 0 24 24" class="google-g-icon">
                          <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z"/>
                          <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.8-5H1.2v3.1C3.2 21.3 7.3 24 12 24Z"/>
                          <path fill="#FBBC05" d="M5.2 14.2c-.2-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2V6.7H1.2C.4 8.3 0 10.1 0 12s.4 3.7 1.2 5.3l4-3.1Z"/>
                          <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.7l4 3.1c1-2.9 3.7-5 6.8-5Z"/>
                        </svg>
                        <span class="sketch-google-label">Sign in with Google</span>
                      </span>
                    </button>
                  {/if}

                  <div class="switch-row">
                    {#if mode === 'reset'}
                      <a href="/login" class="switch-link">Back to Login</a>
                    {:else if forgotMode}
                      <button type="button" onclick={exitForgotMode} class="switch-link">
                        Back to Login
                      </button>
                    {:else if mode === 'login'}
                      <a
                        href="/register"
                        onclick={(e) => switchAuthMode('register', e)}
                        class="switch-link"
                      >
                        Don’t have an account? Register
                      </a>
                    {:else}
                      <a
                        href="/login"
                        onclick={(e) => switchAuthMode('login', e)}
                        class="switch-link"
                      >
                        Already registered? Login
                      </a>
                    {/if}
                  </div>
                </div>
              </form>
              {/if}
            </div>
          </div>

          <!-- BACK FACE (blank sheet with matching cream, two left holes, perforated left edge & center crease) -->
          <div aria-hidden="true" class="paper-face paper-back">
            <div class="paper-surface paper-back-surface">
              <span class="hole-rim hole-top"></span>
              <span class="hole-rim hole-bot"></span>
              <div class="center-crease"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</section>

<style>
  /* avoid-ai-design-ignore-file: T7 — Bricolage Grotesque, Instrument Sans, Caveat, and Special Elite are loaded in ClayAuthLayout.astro */
  .hidden-mask-defs {
    position: absolute;
    width: 0;
    height: 0;
    pointer-events: none;
  }

  .hand-font {
    font-family: 'Caveat', cursive;
  }

  .register-stage {
    position: relative;
    min-height: 100dvh;
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
    padding: 0 0.85rem calc(2.75rem + env(safe-area-inset-bottom, 0px));
    overflow-x: clip;
  }

  .auth-sticky-bar {
    position: sticky;
    top: 0;
    z-index: 35;
    width: calc(100% + 1.7rem);
    margin: 0 -0.85rem 0.75rem;
    padding: calc(0.75rem + env(safe-area-inset-top, 0px)) 1rem 0.7rem;
    border-bottom: 1px solid rgba(43, 42, 51, 0.08);
  }

  .home-crumb {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    font-family: var(--font-display);
    font-size: 0.95rem;
    font-weight: 700;
    letter-spacing: -0.025em;
    color: #201f26;
    text-decoration: none;
    transition: color 140ms ease, opacity 140ms ease;
  }

  .home-crumb:hover {
    color: #0b4cff;
  }

  .register-grid {
    width: 100%;
    max-width: 1120px;
    margin: auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.85rem;
  }

  .canvas-stage-col {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    max-height: 0;
    opacity: 0;
    transform: scale(0.94);
    overflow: hidden;
    pointer-events: none;
    transition:
      max-height 420ms cubic-bezier(0.22, 1, 0.36, 1),
      opacity 300ms ease,
      transform 380ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .register-grid.mobile-anim-active .canvas-stage-col {
    max-height: 360px;
    opacity: 1;
    transform: scale(1);
    pointer-events: auto;
  }

  .canvas-frame {
    position: relative;
    width: min(76vw, 290px);
    container-type: inline-size;
  }

  .clay-loader-wrap {
    position: absolute;
    inset: 0;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .clay-spinner {
    width: 30px;
    height: 30px;
    border-radius: 9999px;
    border: 2.5px solid rgba(43, 42, 51, 0.14);
    border-top-color: #0b4cff;
    animation: claySpin 700ms linear infinite;
  }

  @keyframes claySpin {
    to { transform: rotate(360deg); }
  }

  .clay-canvas {
    display: block;
    width: 100%;
    height: auto;
    user-select: none;
    opacity: 0;
    transition: opacity 200ms ease;
  }

  .clay-canvas.clay-canvas-ready {
    opacity: 1;
  }

  .access-stamp-overlay {
    position: absolute;
    z-index: 20;
    display: flex;
    align-items: center;
    justify-content: center;
    transform: translate(-50%, -50%) rotate(var(--stamp-rot, -19.65deg));
    pointer-events: none;
    transform-origin: center center;
  }

  .access-stamp-text {
    display: block;
    text-align: center;
    font-family: 'Special Elite', monospace;
    font-size: clamp(5.5px, 1.52cqw, 9.5px);
    line-height: 1.08;
    letter-spacing: 0.02em;
    color: #9e2f2c;
    text-shadow:
      0 0 1px rgba(158, 47, 44, 0.55),
      0 0 3px rgba(178, 81, 78, 0.35);
    user-select: none;
  }

  .sketch-status-note {
    position: absolute;
    left: 50%;
    top: 0.45rem;
    transform: translateX(-50%);
    z-index: 26;
    width: min(94%, 440px);
    min-height: 64px;
    padding: 0.85rem 1.35rem;
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    pointer-events: none;
  }

  .sketch-note-svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
  }

  .sketch-note-text {
    position: relative;
    z-index: 2;
    margin: 0;
    font-size: 1.32rem;
    font-weight: 600;
    line-height: 1.2;
    color: #4f4c58;
    letter-spacing: 0.01em;
  }

  .paper-stage-col {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    perspective: 1400px;
  }

  .paper-slot {
    position: relative;
    width: min(92vw, 364px);
    height: 492px;
    filter:
      drop-shadow(0 2px 6px rgba(43, 36, 26, 0.16))
      drop-shadow(0 14px 28px rgba(43, 36, 26, 0.17))
      drop-shadow(0 24px 48px rgba(43, 36, 26, 0.1));
  }

  @media (min-width: 640px) {
    .paper-slot {
      width: 396px;
      height: 522px;
    }
  }

  @media (min-width: 768px) {
    .register-stage {
      justify-content: center;
      padding: 1.5rem 2rem;
    }

    .auth-sticky-bar {
      position: absolute;
      top: 1rem;
      left: 1.35rem;
      width: auto;
      margin: 0;
      padding: 0;
      border-bottom: 0;
      background-color: transparent !important;
    }

    .canvas-stage-col {
      max-height: none;
      opacity: 1;
      transform: none;
      overflow: visible;
      pointer-events: auto;
      transition: none;
    }

    .register-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
      align-items: center;
      gap: 2.25rem;
    }

    .canvas-frame {
      width: 100%;
      max-width: 540px;
    }
  }

  .spine-stub {
    position: absolute;
    top: 0;
    bottom: 0;
    left: -6px;
    z-index: 0;
    width: 18px;
    opacity: 0.9;
    pointer-events: none;
  }

  .spine-svg {
    width: 100%;
    height: 100%;
    filter: drop-shadow(0 4px 10px rgba(43, 42, 51, 0.06));
  }

  .scraps-layer {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    z-index: 30;
    width: 2rem;
    pointer-events: none;
  }

  .scrap-bit {
    position: absolute;
    left: 4px;
    display: block;
    border-radius: 2px;
    background: #ece7da;
    opacity: 0;
    box-shadow: 0 2px 3px rgba(43, 42, 51, 0.12);
  }

  .paper-card {
    position: relative;
    z-index: 10;
    width: 100%;
    height: 100%;
    transform-style: preserve-3d;
  }

  .paper-face {
    position: absolute;
    inset: 0;
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
  }

  .paper-back {
    transform: rotateY(180deg);
  }

  .paper-surface {
    position: relative;
    width: 100%;
    height: 100%;
    border-radius: 14px;
    background: linear-gradient(
      178deg,
      #e8e3d7 0%,
      #eeebe1 48.5%,
      #dfdad0 50%,
      #f5f2ea 51.5%,
      #f1eee5 100%
    );
    box-shadow:
      inset 0 2px 3px rgba(255, 255, 255, 0.65),
      inset 0 -3px 5px rgba(173, 163, 142, 0.18);
    mask: url(#clay-sheet-mask);
    -webkit-mask: url(#clay-sheet-mask);
    mask-size: 100% 100%;
    -webkit-mask-size: 100% 100%;
    mask-repeat: no-repeat;
    -webkit-mask-repeat: no-repeat;
  }

  .paper-front-surface {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 1.25rem 1.65rem 1.2rem 21.5%;
  }

  .paper-back-surface {
    display: block;
  }

  .hole-rim {
    position: absolute;
    left: 11.1%;
    width: 4.8%;
    aspect-ratio: 1 / 1;
    border-radius: 9999px;
    pointer-events: none;
    box-shadow: 0 0 0 2px rgba(145, 134, 114, 0.25);
  }

  .hole-top {
    top: 22.1%;
  }

  .hole-bot {
    top: 74.1%;
  }

  .center-crease {
    pointer-events: none;
    position: absolute;
    left: 0;
    right: 0;
    top: 50%;
    transform: translateY(-50%);
    height: 2px;
    background: linear-gradient(to bottom, rgba(43, 42, 51, 0.06), rgba(255, 255, 255, 0.45));
  }

  .not-found-stamp {
    position: absolute;
    top: 0.85rem;
    right: 1.05rem;
    z-index: 25;
    padding: 0.2rem 0.45rem;
    border: 2px solid #9e2f2c;
    border-radius: 6px;
    font-family: 'Special Elite', monospace;
    font-size: 0.72rem;
    letter-spacing: 0.06em;
    color: #9e2f2c;
    background: rgba(245, 242, 234, 0.78);
    box-shadow: 0 0 3px rgba(158, 47, 44, 0.3);
    text-shadow: 0 0 2px rgba(158, 47, 44, 0.35);
    transform: rotate(-7deg);
    pointer-events: none;
  }

  @media (min-width: 640px) {
    .not-found-stamp {
      top: 1.45rem;
      right: 1.35rem;
      padding: 0.25rem 0.55rem;
      border-width: 2.5px;
      font-size: 0.84rem;
    }
  }

  .sheet-form {
    position: relative;
    z-index: 10;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding-left: 0;
  }

  .sheet-title {
    margin: 0;
    padding-right: 4.5rem;
    font-family: var(--font-display);
    font-size: 1.42rem;
    font-weight: 700;
    line-height: 1.15;
    letter-spacing: -0.025em;
    color: #201f26;
  }

  .sheet-fields {
    display: flex;
    flex-direction: column;
    gap: 0.34rem;
    margin: auto 0;
  }

  .field-group {
    position: relative;
  }

  .label-row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .field-label {
    display: block;
    font-family: var(--font-sans);
    font-size: 0.78rem;
    font-weight: 600;
    letter-spacing: 0.01em;
    line-height: 1.2;
    color: #4f4c59;
  }

  .inline-link {
    border: 0;
    padding: 0.1rem 0.2rem;
    background: transparent;
    font-family: var(--font-sans);
    font-size: 0.75rem;
    font-weight: 600;
    color: #4f4c59;
    text-decoration: underline;
    text-underline-offset: 2px;
    cursor: pointer;
  }

  .inline-link:hover {
    color: #2b2a33;
  }

  .handwriting-input {
    width: 100%;
    background: transparent;
    border: 0;
    padding: 0.1rem 0 0.14rem;
    font-size: 1.42rem;
    font-weight: 600;
    font-style: normal;
    line-height: 1.25;
    color: #2b2a33;
    caret-color: #1f2430;
  }

  .handwriting-input::placeholder {
    font-family: var(--font-sans);
    font-size: 0.92rem;
    font-weight: 500;
    font-style: normal;
    letter-spacing: -0.01em;
    color: rgba(43, 42, 51, 0.44);
  }

  .batch-select {
    font-family: var(--font-sans);
    font-size: 0.92rem;
    font-weight: 600;
    line-height: 1.45;
    padding: 0.24rem 1.25rem 0.24rem 0;
    max-width: 100%;
    text-overflow: ellipsis;
    overflow: hidden;
    white-space: nowrap;
    cursor: pointer;
  }

  .pw-input {
    font-family: var(--font-sans);
    font-style: normal;
    font-size: 0.98rem;
    font-weight: 600;
    letter-spacing: 0.02em;
    line-height: 1.45;
    padding: 0.22rem 0 0.22rem;
    font-variant-numeric: tabular-nums;
  }

  .pw-input[data-masked='true'][data-has-value='true'] {
    letter-spacing: 0.28em;
    font-size: 1.08rem;
  }

  .pw-input[data-masked='false'][data-has-value='true'] {
    letter-spacing: 0.04em;
  }

  .handwriting-input:focus {
    outline: none;
  }

  .handwriting-input:disabled {
    opacity: 0.88;
  }

  .handwriting-input:-webkit-autofill,
  .handwriting-input:-webkit-autofill:hover,
  .handwriting-input:-webkit-autofill:focus {
    -webkit-text-fill-color: #2b2a33;
    transition: background-color 9999s ease-out 0s;
    box-shadow: 0 0 0 1000px transparent inset;
  }

  .pw-row {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }

  .pw-toggle {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.25rem;
    height: 2.25rem;
    flex-shrink: 0;
    border: 0;
    border-radius: 9999px;
    background: transparent;
    color: #474551;
    cursor: pointer;
    transition: background-color 140ms ease, color 140ms ease, transform 180ms cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  .pw-toggle:hover {
    background: rgba(43, 42, 51, 0.08);
    color: #2b2a33;
  }

  .pw-toggle:active {
    transform: scale(0.92);
  }

  .pw-icon {
    position: absolute;
    width: 1.05rem;
    height: 1.05rem;
  }

  .field-underline {
    display: block;
    width: 100%;
    height: 7px;
    pointer-events: none;
    color: rgba(43, 42, 51, 0.38);
    transition: color 150ms ease;
  }

  .field-group:focus-within .field-underline {
    color: #2b2a33;
  }

  .field-error {
    margin: 0.1rem 0 0;
    min-height: 0.95rem;
    font-size: 0.72rem;
    line-height: 1.15;
    color: #a61b1b;
  }

  .forgot-confirm {
    margin: 0.45rem 0 0;
    padding: 0.65rem 0.85rem;
    border-radius: 6px;
    border: 1.5px dashed rgba(79, 76, 88, 0.42);
    background: rgba(247, 243, 230, 0.78);
    font-family: 'Caveat', cursive;
    font-size: 1.15rem;
    font-weight: 600;
    line-height: 1.2;
    color: #4f4c58;
    box-shadow: 2px 2px 0 rgba(79, 76, 88, 0.08);
  }

  .verify-mail-card {
    position: absolute;
    inset: 0;
    z-index: 12;
    margin: auto;
    display: flex;
    max-width: 360px;
    max-height: fit-content;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 1.75rem 1.5rem;
    border-radius: 14px;
    border: 1px solid rgba(43, 42, 51, 0.14);
    background: #fcfaf4;
    box-shadow:
      0 1px 2px rgba(22, 21, 19, 0.04),
      0 8px 24px rgba(22, 21, 19, 0.08);
  }

  .verify-mail-icon {
    display: flex;
    height: 44px;
    width: 44px;
    align-items: center;
    justify-content: center;
    border-radius: 10px;
    background: rgba(11, 76, 255, 0.08);
    color: #0b4cff;
  }

  .verify-mail-title {
    margin: 0.85rem 0 0;
    font-family: 'Bricolage Grotesque', sans-serif;
    font-size: 1.35rem;
    font-weight: 700;
    letter-spacing: -0.025em;
    color: #161513;
  }

  .verify-mail-copy {
    margin: 0.55rem 0 0;
    font-size: 0.86rem;
    line-height: 1.5;
    color: #5b574f;
  }

  .verify-mail-copy strong {
    color: #161513;
    font-weight: 600;
    word-break: break-word;
  }

  .verify-mail-actions {
    margin-top: 1.25rem;
    display: flex;
    width: 100%;
    flex-direction: column;
    gap: 0.6rem;
  }

  .verify-mail-primary {
    display: inline-flex;
    height: 42px;
    width: 100%;
    align-items: center;
    justify-content: center;
    border-radius: 10px;
    background: #161513;
    padding: 0 1.25rem;
    font-family: 'Bricolage Grotesque', sans-serif;
    font-size: 0.9rem;
    font-weight: 600;
    color: #f5f4f0;
    text-decoration: none;
    transition: background-color 180ms ease;
  }

  .verify-mail-primary:hover {
    background: #0b4cff;
  }

  .verify-mail-secondary {
    display: inline-flex;
    height: 36px;
    width: 100%;
    align-items: center;
    justify-content: center;
    font-size: 0.8rem;
    font-weight: 600;
    color: #5b574f;
    text-decoration: none;
  }

  .verify-mail-secondary:hover {
    color: #161513;
    text-decoration: underline;
  }

  .sheet-footer {
    padding-top: 0.1rem;
  }

  .server-error {
    margin: 0 0 0.3rem;
    min-height: 1rem;
    font-size: 0.76rem;
    font-weight: 500;
    line-height: 1.2;
    color: #a61b1b;
  }

  .sketch-primary-btn,
  .sketch-google-btn {
    position: relative;
    width: 100%;
    border: 0;
    padding: 0;
    background: transparent;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    transition: transform 130ms ease, filter 130ms ease, opacity 130ms ease;
  }

  .sketch-primary-btn {
    height: 46px;
  }

  .sketch-google-btn {
    margin-top: 0.45rem;
    height: 41px;
  }

  .sketch-bg-svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    overflow: visible;
  }

  .sketch-primary-label {
    position: relative;
    z-index: 2;
    font-family: var(--font-display);
    font-size: 1.02rem;
    font-weight: 800;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    line-height: 1;
    color: #ffffff;
    -webkit-text-stroke: 2px #18171c;
    paint-order: stroke fill;
    text-shadow:
      0 2px 0 #18171c,
      1px 1px 0 #18171c,
      -1px -1px 0 #18171c;
    user-select: none;
  }

  .sketch-google-inner {
    position: relative;
    z-index: 2;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.55rem;
  }

  .sketch-google-label {
    font-family: var(--font-display);
    font-size: 0.84rem;
    font-weight: 800;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    line-height: 1;
    color: #1f1e26;
    text-shadow: 0 1px 0 rgba(255, 255, 255, 0.85);
    user-select: none;
  }

  .sketch-primary-btn:hover:not(:disabled),
  .sketch-google-btn:hover:not(:disabled) {
    transform: translateY(-1px);
    filter: contrast(1.06);
  }

  .sketch-primary-btn:active:not(:disabled),
  .sketch-google-btn:active:not(:disabled) {
    transform: translateY(2px);
  }

  .sketch-primary-btn:disabled,
  .sketch-google-btn:disabled {
    opacity: 0.72;
    cursor: wait;
  }

  .sketch-primary-btn:focus-visible,
  .sketch-google-btn:focus-visible {
    outline: 2px solid #0b4cff;
    outline-offset: 2px;
    border-radius: 12px;
  }

  .google-g-icon {
    width: 0.95rem;
    height: 0.95rem;
    flex-shrink: 0;
  }

  .switch-row {
    margin-top: 0.45rem;
    text-align: center;
  }

  .switch-link {
    display: inline-block;
    border: 0;
    background: transparent;
    padding: 0.15rem 0.35rem;
    font-family: var(--font-sans);
    font-size: 0.82rem;
    font-weight: 600;
    color: #4b4956;
    text-decoration: none;
    cursor: pointer;
  }

  /* Classmate notebook rules + clean structural typography */
  .classmate-rules {
    position: absolute;
    inset: 19% 4.5% 5.5% 18.2%;
    z-index: 1;
    pointer-events: none;
    border-top: 1px solid rgba(214, 98, 98, 0.24);
    background-image: repeating-linear-gradient(
      to bottom,
      transparent 0,
      transparent 27px,
      rgba(92, 140, 198, 0.12) 27px,
      rgba(92, 140, 198, 0.12) 28px
    );
  }

  .classmate-margin {
    position: absolute;
    top: 3.5%;
    bottom: 3.5%;
    left: 18.2%;
    width: 4px;
    z-index: 2;
    pointer-events: none;
    border-left: 1.5px solid rgba(214, 98, 98, 0.32);
    border-right: 1px solid rgba(214, 98, 98, 0.16);
  }

  .sheet-tabs {
    display: inline-grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.22rem;
    padding: 0.22rem;
    margin-bottom: 0.55rem;
    border-radius: 10px;
    background: rgba(43, 42, 51, 0.06);
    width: fit-content;
  }

  .sheet-tab {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0.28rem 0.85rem;
    border-radius: 8px;
    font-family: var(--font-display);
    font-size: 0.78rem;
    font-weight: 600;
    color: #5b5966;
    text-decoration: none;
    transition: background-color 140ms ease, color 140ms ease, box-shadow 140ms ease;
  }

  .sheet-tab:hover {
    color: #1f1e26;
  }

  .sheet-tab.is-active {
    background: #fffdf7;
    color: #1f1e26;
    box-shadow: 0 1px 3px rgba(43, 42, 51, 0.12);
  }

  .switch-link:hover {
    color: #2b2a33;
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .recovery-account-note {
    margin: 0.35rem 0 0;
    font-family: var(--font-sans);
    font-size: 0.78rem;
    font-weight: 600;
    color: #4f4c59;
  }

  .recovery-copy {
    margin: 0;
    font-family: var(--font-sans);
    font-size: 0.88rem;
    line-height: 1.5;
    color: #3e3c47;
  }

  .strength-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    margin-top: 0.3rem;
  }

  .strength-bars {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.25rem;
    flex: 1;
  }

  .strength-bar {
    height: 4px;
    border-radius: 9999px;
    background: rgba(43, 42, 51, 0.14);
    transition: background-color 180ms ease;
  }

  .strength-bar[data-level='1'] {
    background: #9e2f2c;
  }

  .strength-bar[data-level='2'] {
    background: #92600e;
  }

  .strength-bar[data-level='3'] {
    background: #0f766e;
  }

  .strength-bar[data-level='4'] {
    background: #0b4cff;
  }

  .strength-label {
    font-family: var(--font-sans);
    font-size: 0.7rem;
    font-weight: 600;
    color: #4f4c59;
    white-space: nowrap;
  }
</style>
