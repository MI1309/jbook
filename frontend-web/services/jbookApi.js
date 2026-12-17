import Cookies from 'js-cookie';
import { requestJson } from '@/lib/api-client';

class JBookAPI {
  constructor() {
    this.token = null;
  }
  
  setToken(token) {
    this.token = token;
    if (typeof window !== 'undefined') {
      Cookies.set('access_token', token, { expires: 30 });
    }
  }
  
  getToken() {
    if (!this.token && typeof window !== 'undefined') {
      this.token = Cookies.get('access_token');
    }
    return this.token;
  }
  
  async request(endpoint, options = {}) {
    return requestJson(endpoint, { ...options, token: this.getToken() });
  }
  
  // Auth
  login(credentials) {
    return this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials)
    });
  }
  
  register(data) {
    return this.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }
  
  getProfile() {
    return this.request('/auth/me');
  }
  
  // Content
  getKotobaList(params = {}) {
    const queryParams = {};
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) {
        queryParams[key] = String(value);
      }
    });
    const query = new URLSearchParams(queryParams).toString();
    return this.request(`/content/kotoba?${query}`);
  }
  
  getRandomKotoba(level) {
    const query = level ? `?level=${level}` : '';
    return this.request(`/content/random-kotoba${query}`);
  }
  
  // Learning
  submitPractice(data) {
    return this.request('/learning/practice/submit', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }
  
  getAnalytics() {
    return this.request('/learning/practice/analytics');
  }

  // Custom Modules
  getCustomModules() {
    return this.request('/content/custom-modules');
  }

  getCustomModule(id) {
    return this.request(`/content/custom-modules/${id}`);
  }

  getCustomModuleQuestions(id) {
    return this.request(`/content/custom-modules/${id}/questions`);
  }

  submitCustomModuleAnswers(id, answers) {
    return this.request(`/content/custom-modules/${id}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers })
    });
  }

  // Admin Custom Modules
  adminGetCustomModules() {
    return this.request('/admin/custom-modules');
  }

  adminGetCustomModule(id) {
    return this.request(`/admin/custom-modules/${id}`);
  }

  adminCreateCustomModule(data) {
    return this.request('/admin/custom-modules', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  adminUpdateCustomModule(id, data) {
    return this.request(`/admin/custom-modules/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  }

  adminDeleteCustomModule(id) {
    return this.request(`/admin/custom-modules/${id}`, {
      method: 'DELETE'
    });
  }

  adminGetCustomModuleQuestions(id) {
    return this.request(`/admin/custom-modules/${id}/questions`);
  }

  adminCreateCustomModuleQuestion(id, data) {
    return this.request(`/admin/custom-modules/${id}/questions`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  adminDeleteCustomModuleQuestion(id) {
    return this.request(`/admin/custom-questions/${id}`, {
      method: 'DELETE'
    });
  }

  async adminUploadCustomModuleExcel(id, file) {
    const formData = new FormData();
    formData.append('file', file);

    return this.request(`/admin/custom-modules/${id}/upload-excel`, {
      method: 'POST',
      body: formData
    });
  }
}

export const jbookApi = new JBookAPI();
