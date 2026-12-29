/**
 * Lumina & Form - Premium Lighting Studio
 * Main Application JavaScript
 */

(function() {
  'use strict';

  const CONFIG = {
    modelPath: 'model.glb',
    canvasId: 'model-canvas',
    loadingTimeout: 5000,
    autoRotateSpeed: 0.5
  };

  const state = {
    isRotating: false,
    isWebGLSupported: false,
    scene: null,
    camera: null,
    renderer: null,
    model: null,
    animationId: null,
    viewerFailed: false
  };

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => document.querySelectorAll(selector);

  const debounce = (fn, delay) => {
    let timeoutId;
    return (...args) => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => fn.apply(this, args), delay);
    };
  };

  // ===== 3D Viewer Module =====
  const Viewer3D = {
    init() {
      const canvas = $(`#${CONFIG.canvasId}`);
      if (!canvas) return;

      const controls = [$('#rotate-btn'), $('#reset-btn')];
      controls.forEach(btn => { if (btn) btn.disabled = true; });
      canvas.addEventListener('webglcontextlost', event => {
        event.preventDefault();
        this.showFallback('3D context lost — static model preview');
      });
      state.isWebGLSupported = this.checkWebGLSupport();
      if (!state.isWebGLSupported) return this.showFallback('Interactive 3D unavailable — static model preview');
      if (!window.THREE?.Scene || !window.THREE?.GLTFLoader) return this.showFallback('3D renderer unavailable — static model preview');
      try {
        this.createScene();
        this.loadModel();
      } catch (error) {
        this.showFallback('3D initialization failed — static model preview');
      }
    },

    checkWebGLSupport() {
      try {
        const canvas = document.createElement('canvas');
        return !!(canvas.getContext('webgl') || canvas.getContext('experimental-webgl'));
      } catch (e) {
        return false;
      }
    },

    createScene() {
      const canvas = $(`#${CONFIG.canvasId}`);
      const container = $('.hero-3d-wrapper');
      if (!canvas || !container) return;

      state.scene = new THREE.Scene();
      state.scene.background = null;

      state.camera = new THREE.PerspectiveCamera(60, container.offsetWidth / container.offsetHeight, 0.1, 1000);
      state.camera.position.set(0, 0, 8);

      state.renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
      state.renderer.setSize(container.offsetWidth, container.offsetHeight);
      state.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      state.renderer.shadowMap.enabled = true;

      // Ambient light
      const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
      state.scene.add(ambientLight);

      // Hemisphere light for environmental color
      const hemisphereLight = new THREE.HemisphereLight(0x87ceeb, 0x543600, 0.4);
      state.scene.add(hemisphereLight);

      // Directional light for depth
      const dirLight = new THREE.DirectionalLight(0xfff5e6, 0.8);
      dirLight.position.set(5, 10, 7);
      dirLight.castShadow = true;
      state.scene.add(dirLight);

      // Rim light
      const rimLight = new THREE.DirectionalLight(0xc9a962, 0.3);
      rimLight.position.set(-5, 5, -3);
      state.scene.add(rimLight);

      window.addEventListener('resize', debounce(() => this.onResize(), 250));
      this.onResize();
    },

    async loadModel() {
      if (!window.THREE?.GLTFLoader) {
        this.showFallback('Model loader unavailable');
        return;
      }

      const loader = new THREE.GLTFLoader();
      let timedOut = false;
      const timeoutId = setTimeout(() => {
        timedOut = true;
        this.showFallback('3D loading timed out — static model preview');
      }, CONFIG.loadingTimeout);

      try {
        const gltf = await loader.loadAsync(CONFIG.modelPath);
        clearTimeout(timeoutId);
        if (timedOut || state.viewerFailed || !state.renderer || !gltf?.scene) return;
        state.model = gltf.scene;
        this.centerModel();
        state.scene.add(state.model);
        state.renderer.render(state.scene, state.camera);
        $('.model-fallback')?.classList.add('hidden');
        [$('#rotate-btn'), $('#reset-btn')].forEach(btn => { if (btn) btn.disabled = false; });
        this.animate();
      } catch (error) {
        clearTimeout(timeoutId);
        console.error('Error loading model:', error);
        this.showFallback('Unable to load 3D model — static model preview');
      }
    },

    centerModel() {
      if (!state.model) return;
      const box = new THREE.Box3().setFromObject(state.model);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z);
      if (!Number.isFinite(maxDim) || maxDim <= 0) throw new Error('Invalid model dimensions');
      const factor = 3 / maxDim;
      state.model.scale.multiplyScalar(factor);
      state.model.position.sub(center.multiplyScalar(factor));
    },

    showFallback(message) {
      state.viewerFailed = true;
      if (state.animationId) cancelAnimationFrame(state.animationId);
      state.animationId = null;
      state.isRotating = false;
      [$('#rotate-btn'), $('#reset-btn')].forEach(btn => { if (btn) { btn.disabled = true; btn.setAttribute('aria-pressed', 'false'); } });
      const fallback = $('.model-fallback');
      if (fallback) {
        fallback.classList.remove('hidden');
        const p = fallback.querySelector('p');
        if (p) p.textContent = message;
      }
    },

    animate() {
      state.animationId = requestAnimationFrame(() => this.animate());
      if (state.isRotating && state.model) {
        state.model.rotation.y += CONFIG.autoRotateSpeed * 0.01;
      }
      if (state.renderer && state.camera && state.scene) {
        try { state.renderer.render(state.scene, state.camera); } catch (error) { this.showFallback('3D rendering interrupted — static model preview'); }
      }
    },

    onResize() {
      if (!state.camera || !state.renderer) return;
      const container = $('.hero-3d-wrapper');
      if (!container) return;
      state.camera.aspect = container.offsetWidth / container.offsetHeight;
      state.camera.updateProjectionMatrix();
      try { state.renderer.setSize(container.offsetWidth, container.offsetHeight); } catch (error) { this.showFallback('3D resize failed — static model preview'); }
    },

    toggleRotation() {
      if (state.viewerFailed || !state.model) return;
      state.isRotating = !state.isRotating;
      const btn = $('#rotate-btn');
      if (btn) btn.setAttribute('aria-pressed', state.isRotating);
    },

    resetView() {
      if (state.model) state.model.rotation.set(0, 0, 0);
      if (state.camera) {
        state.camera.position.set(0, 0, 8);
        state.camera.lookAt(0, 0, 0);
      }
      state.isRotating = false;
      const btn = $('#rotate-btn');
      if (btn) btn.setAttribute('aria-pressed', 'false');
    },

    dispose() {
      if (state.animationId) cancelAnimationFrame(state.animationId);
      if (state.renderer) state.renderer.dispose();
      if (state.scene) state.scene.clear();
    }
  };

  // ===== Form Module =====
  const FormHandler = {
    errors: {},
    isSubmitting: false,

    init() {
      const form = $('#inquiry-form');
      if (!form) return;

      $$('.form-group input, .form-group select, .form-group textarea').forEach(field => {
        field.addEventListener('blur', () => this.validateField(field));
        field.addEventListener('input', debounce(() => this.validateField(field), 300));
      });

      form.addEventListener('submit', (e) => this.handleSubmit(e));

      const privacyCheckbox = $('#privacy');
      if (privacyCheckbox) {
        privacyCheckbox.addEventListener('change', () => this.validateField(privacyCheckbox));
      }

      $('#close-modal')?.addEventListener('click', () => this.closeModal());
      $('#success-modal')?.addEventListener('click', (e) => {
        if (e.target === e.currentTarget) this.closeModal();
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') this.closeModal();
      });
    },

    validateField(field) {
      const value = field.value.trim();
      const name = field.name || field.id;
      let error = '';

      switch (name) {
        case 'name':
          error = !value ? 'Please enter your name' : value.length < 2 ? 'Name must be at least 2 characters' : '';
          break;
        case 'email':
          error = !value ? 'Please enter your email address' : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? 'Please enter a valid email address' : '';
          break;
        case 'interest':
          error = !value ? 'Please select your project interest' : '';
          break;
        case 'message':
          error = !value ? 'Please enter your project details' : value.length < 10 ? 'Message must be at least 10 characters' : '';
          break;
        case 'privacy':
          error = !field.checked ? 'You must agree to the privacy policy' : '';
          break;
      }

      this.errors[name] = error;
      this.updateFieldUI(field, error);
      return !error;
    },

    updateFieldUI(field, error) {
      const formGroup = field.closest('.form-group');
      if (!formGroup) return;
      const errorEl = formGroup.querySelector('.error-message');
      field.classList.remove('valid', 'error');
      if (error) {
        field.classList.add('error');
        if (errorEl) errorEl.textContent = error;
        field.setAttribute('aria-invalid', 'true');
      } else if (field.value || field.type === 'checkbox') {
        field.classList.add('valid');
        if (errorEl) errorEl.textContent = '';
        field.setAttribute('aria-invalid', 'false');
      }
    },

    validateAll() {
      const form = $('#inquiry-form');
      if (!form) return false;
      let isValid = true;
      form.querySelectorAll('input, select, textarea').forEach(field => {
        if (!this.validateField(field)) isValid = false;
      });
      return isValid;
    },

    handleSubmit(e) {
      e.preventDefault();
      if (this.isSubmitting) return;
      if (!this.validateAll()) {
        $('#inquiry-form .error')?.focus();
        return;
      }

      this.isSubmitting = true;
      const submitBtn = $('.btn-submit');
      if (submitBtn) {
        submitBtn.classList.add('loading');
        submitBtn.disabled = true;
      }

      const formData = new FormData(e.target);
      const data = Object.fromEntries(formData.entries());
      localStorage.setItem('lumina_inquiry', JSON.stringify({ ...data, submittedAt: new Date().toISOString() }));

      setTimeout(() => {
        this.isSubmitting = false;
        if (submitBtn) {
          submitBtn.classList.remove('loading');
          submitBtn.disabled = false;
        }
        this.showModal();
        e.target.reset();
        $$('.form-group input, .form-group select, .form-group textarea').forEach(field => {
          field.classList.remove('valid', 'error');
          const errorMessage = field.closest('.form-group')?.querySelector('.error-message');
          if (errorMessage) errorMessage.textContent = '';
        });
      }, 1500);
    },

    showModal() {
      const modal = $('#success-modal');
      if (modal) {
        modal.hidden = false;
        modal.classList.add('active');
        $('#close-modal')?.focus();
      }
    },

    closeModal() {
      const modal = $('#success-modal');
      if (modal) {
        modal.hidden = true;
        modal.classList.remove('active');
      }
    }
  };

  // ===== Navigation Module =====
  const Navigation = {
    init() {
      const toggle = $('.nav-toggle');
      const menu = $('#nav-menu');
      if (!toggle || !menu) return;

      toggle.addEventListener('click', () => this.toggleMenu());
      
      // Close on link click
      menu.querySelectorAll('a').forEach(link => {
        link.addEventListener('click', () => this.closeMenu());
      });

      // Close on escape
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') this.closeMenu();
      });

      // Smooth scroll
      document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', (e) => this.handleSmoothScroll(e, anchor));
      });
    },

    toggleMenu() {
      const menu = $('#nav-menu');
      const toggle = $('.nav-toggle');
      const isActive = menu.classList.toggle('active');
      if (toggle) toggle.setAttribute('aria-expanded', isActive);
    },

    closeMenu() {
      const menu = $('#nav-menu');
      const toggle = $('.nav-toggle');
      if (menu) menu.classList.remove('active');
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
    },

    handleSmoothScroll(e, anchor) {
      const targetId = anchor.getAttribute('href');
      if (targetId === '#') return;
      const target = $(targetId);
      if (!target) return;

      e.preventDefault();
      const headerHeight = $('.site-header')?.offsetHeight || 0;
      const targetPosition = target.offsetTop - headerHeight;

      window.scrollTo({ top: targetPosition, behavior: 'smooth' });
    }
  };

  // ===== Scroll Effects Module =====
  const ScrollEffects = {
    init() {
      window.addEventListener('scroll', debounce(() => this.handleScroll(), 100));
      this.handleScroll();
    },

    handleScroll() {
      const header = $('.site-header');
      if (!header) return;

      if (window.scrollY > 100) {
        header.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.2)';
      } else {
        header.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.15)';
      }
    }
  };

  // ===== Initialize on DOM Ready =====
  document.addEventListener('DOMContentLoaded', () => {
    Navigation.init();
    FormHandler.init();
    ScrollEffects.init();

    // Bind 3D viewer controls
    $('#rotate-btn')?.addEventListener('click', () => Viewer3D.toggleRotation());
    $('#reset-btn')?.addEventListener('click', () => Viewer3D.resetView());

    // Initialize 3D viewer after a short delay to ensure Three.js loads
    setTimeout(() => Viewer3D.init(), 500);
  });

  // Handle page unload
  window.addEventListener('beforeunload', () => Viewer3D.dispose());
})();
