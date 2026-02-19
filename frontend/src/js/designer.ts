// Designer interface logic for image generation

import { apiClient, ApiError } from './api-client';
import type { DesignerResponse } from './types';

interface GeneratedImage {
  url: string;
  key: string;
  timestamp: string;
  description: string;
}

export class DesignerInterface {
  private userId: string;
  private descriptionInput: HTMLTextAreaElement;
  private generateButton: HTMLButtonElement;
  private currentImageContainer: HTMLElement;
  private galleryContainer: HTMLElement;
  private errorContainer: HTMLElement;
  private isLoading: boolean = false;
  private imageHistory: GeneratedImage[] = [];

  // Configuration inputs
  private widthInput: HTMLInputElement;
  private heightInput: HTMLInputElement;
  private cfgScaleInput: HTMLInputElement;
  private stepsInput: HTMLInputElement;

  constructor(userId: string) {
    this.userId = userId;
    
    // Get DOM elements
    this.descriptionInput = document.getElementById('idea-description') as HTMLTextAreaElement;
    this.generateButton = document.getElementById('generate-btn') as HTMLButtonElement;
    this.currentImageContainer = document.getElementById('current-image') as HTMLElement;
    this.galleryContainer = document.getElementById('image-gallery') as HTMLElement;
    this.errorContainer = document.getElementById('error-container') as HTMLElement;

    // Configuration inputs
    this.widthInput = document.getElementById('width') as HTMLInputElement;
    this.heightInput = document.getElementById('height') as HTMLInputElement;
    this.cfgScaleInput = document.getElementById('cfg-scale') as HTMLInputElement;
    this.stepsInput = document.getElementById('steps') as HTMLInputElement;

    this.setupEventListeners();
    this.loadHistoryFromStorage();
  }

  private setupEventListeners(): void {
    this.generateButton.addEventListener('click', () => this.generateImage());

    // Update range input displays
    this.cfgScaleInput.addEventListener('input', (e) => {
      const target = e.target as HTMLInputElement;
      document.getElementById('cfg-scale-value')!.textContent = target.value;
    });

    this.stepsInput.addEventListener('input', (e) => {
      const target = e.target as HTMLInputElement;
      document.getElementById('steps-value')!.textContent = target.value;
    });
  }

  private loadHistoryFromStorage(): void {
    const storedHistory = localStorage.getItem('image_history');
    if (storedHistory) {
      try {
        this.imageHistory = JSON.parse(storedHistory);
        this.renderGallery();
      } catch (error) {
        console.error('Failed to load image history:', error);
      }
    }
  }

  private saveHistoryToStorage(): void {
    localStorage.setItem('image_history', JSON.stringify(this.imageHistory));
  }

  async generateImage(): Promise<void> {
    const description = this.descriptionInput.value.trim();

    if (!description) {
      this.showError('Please enter an idea description');
      return;
    }

    if (description.length < 10) {
      this.showError('Description must be at least 10 characters long');
      return;
    }

    if (this.isLoading) {
      return;
    }

    this.clearError();
    this.setLoading(true);

    try {
      // Get configuration values
      const imageConfig = {
        width: parseInt(this.widthInput.value),
        height: parseInt(this.heightInput.value),
        cfg_scale: parseFloat(this.cfgScaleInput.value),
        steps: parseInt(this.stepsInput.value),
      };

      // Generate image
      const response = await apiClient.generateImage(
        this.userId,
        description,
        imageConfig
      );

      // Display current image
      this.displayCurrentImage(response, description);

      // Add to history
      this.addToHistory(response, description);

      // Clear description input
      this.descriptionInput.value = '';
    } catch (error) {
      if (error instanceof ApiError) {
        this.showError(error.message);
      } else {
        this.showError('An unexpected error occurred. Please try again.');
      }
    } finally {
      this.setLoading(false);
    }
  }

  private displayCurrentImage(response: DesignerResponse, description: string): void {
    const time = new Date(response.timestamp).toLocaleString();

    this.currentImageContainer.innerHTML = `
      <div class="image-card">
        <img src="${response.image_url}" alt="${description}" class="generated-image">
        <div class="image-info">
          <p><strong>Description:</strong> ${this.escapeHtml(description)}</p>
          <p class="text-muted">Generated: ${time}</p>
          <p class="text-muted">Image Key: ${response.image_key}</p>
          <a href="${response.image_url}" target="_blank" class="btn btn-primary mt-1">Open Full Size</a>
        </div>
      </div>
    `;
  }

  private addToHistory(response: DesignerResponse, description: string): void {
    const image: GeneratedImage = {
      url: response.image_url,
      key: response.image_key,
      timestamp: response.timestamp,
      description,
    };

    this.imageHistory.unshift(image); // Add to beginning
    
    // Keep only last 20 images
    if (this.imageHistory.length > 20) {
      this.imageHistory = this.imageHistory.slice(0, 20);
    }

    this.saveHistoryToStorage();
    this.renderGallery();
  }

  private renderGallery(): void {
    if (this.imageHistory.length === 0) {
      this.galleryContainer.innerHTML = '<p class="text-muted text-center">No images generated yet</p>';
      return;
    }

    this.galleryContainer.innerHTML = this.imageHistory.map(image => {
      const time = new Date(image.timestamp).toLocaleString();
      return `
        <div class="gallery-item">
          <img src="${image.url}" alt="${this.escapeHtml(image.description)}" class="gallery-image">
          <div class="gallery-info">
            <p class="gallery-description">${this.escapeHtml(image.description)}</p>
            <p class="text-muted" style="font-size: 0.875rem;">${time}</p>
          </div>
        </div>
      `;
    }).join('');
  }

  private showError(message: string): void {
    this.errorContainer.innerHTML = `<div class="error-message">${message}</div>`;
    this.errorContainer.classList.remove('hidden');
  }

  private clearError(): void {
    this.errorContainer.innerHTML = '';
    this.errorContainer.classList.add('hidden');
  }

  private setLoading(loading: boolean): void {
    this.isLoading = loading;
    this.generateButton.disabled = loading;
    this.descriptionInput.disabled = loading;

    if (loading) {
      this.generateButton.innerHTML = '<div class="loading"></div> Generating...';
      this.currentImageContainer.innerHTML = `
        <div class="loading-container">
          <div class="loading"></div>
          <p class="text-muted mt-2">Generating your image... This may take up to 60 seconds.</p>
        </div>
      `;
    } else {
      this.generateButton.textContent = 'Generate Image';
    }
  }

  private escapeHtml(text: string): string {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  clearHistory(): void {
    if (confirm('Are you sure you want to clear all image history?')) {
      this.imageHistory = [];
      localStorage.removeItem('image_history');
      this.renderGallery();
    }
  }
}
