// Cost monitoring logic

import { apiClient, ApiError } from './api-client';
import type { CostResponse, ServiceCost } from './types';

export class CostMonitor {
  private currentPeriod: 'current_month' | 'last_7_days' | 'last_30_days' = 'current_month';
  private costData: CostResponse | null = null;
  private isLoading: boolean = false;

  // DOM elements
  private periodSelector: HTMLSelectElement;
  private refreshButton: HTMLButtonElement;
  private totalCostElement: HTMLElement;
  private periodInfoElement: HTMLElement;
  private servicesTableElement: HTMLElement;
  private chartContainer: HTMLElement;
  private errorContainer: HTMLElement;

  constructor() {
    // Get DOM elements
    this.periodSelector = document.getElementById('period-selector') as HTMLSelectElement;
    this.refreshButton = document.getElementById('refresh-btn') as HTMLButtonElement;
    this.totalCostElement = document.getElementById('total-cost') as HTMLElement;
    this.periodInfoElement = document.getElementById('period-info') as HTMLElement;
    this.servicesTableElement = document.getElementById('services-table') as HTMLElement;
    this.chartContainer = document.getElementById('chart-container') as HTMLElement;
    this.errorContainer = document.getElementById('error-container') as HTMLElement;

    this.setupEventListeners();
    this.fetchCosts();
  }

  private setupEventListeners(): void {
    this.periodSelector.addEventListener('change', (e) => {
      const target = e.target as HTMLSelectElement;
      this.currentPeriod = target.value as 'current_month' | 'last_7_days' | 'last_30_days';
      this.fetchCosts();
    });

    this.refreshButton.addEventListener('click', () => {
      this.fetchCosts();
    });
  }

  async fetchCosts(): Promise<void> {
    if (this.isLoading) {
      return;
    }

    this.setLoading(true);
    this.clearError();

    try {
      this.costData = await apiClient.getCosts(this.currentPeriod);
      this.renderCostData();
    } catch (error) {
      if (error instanceof ApiError) {
        this.showError(error.message);
      } else {
        this.showError('Failed to fetch cost data. Please try again.');
      }
    } finally {
      this.setLoading(false);
    }
  }

  private renderCostData(): void {
    if (!this.costData) {
      return;
    }

    // Render total cost
    this.totalCostElement.innerHTML = `
      <div style="font-size: 3rem; font-weight: 700; color: var(--primary-color);">
        ${this.costData.currency} ${this.costData.total.toFixed(2)}
      </div>
    `;

    // Render period info
    const startDate = new Date(this.costData.start_date).toLocaleDateString();
    const endDate = new Date(this.costData.end_date).toLocaleDateString();
    this.periodInfoElement.innerHTML = `
      <p class="text-muted">
        ${startDate} - ${endDate}
      </p>
    `;

    // Render services table
    this.renderServicesTable();

    // Render chart
    this.renderChart();
  }

  private renderServicesTable(): void {
    if (!this.costData || this.costData.services.length === 0) {
      this.servicesTableElement.innerHTML = '<p class="text-muted text-center">No cost data available for this period</p>';
      return;
    }

    // Sort services by cost (descending)
    const sortedServices = [...this.costData.services].sort((a, b) => b.amount - a.amount);

    const tableHtml = `
      <table style="width: 100%; border-collapse: collapse;">
        <thead>
          <tr style="border-bottom: 2px solid var(--border-color);">
            <th style="text-align: left; padding: 0.75rem;">Service</th>
            <th style="text-align: right; padding: 0.75rem;">Amount</th>
            <th style="text-align: right; padding: 0.75rem;">Percentage</th>
          </tr>
        </thead>
        <tbody>
          ${sortedServices.map(service => {
            const percentage = this.costData!.total > 0 
              ? (service.amount / this.costData!.total * 100).toFixed(1)
              : '0.0';
            
            return `
              <tr style="border-bottom: 1px solid var(--border-color);">
                <td style="padding: 0.75rem;">${this.escapeHtml(service.service)}</td>
                <td style="text-align: right; padding: 0.75rem; font-weight: 600;">
                  ${this.costData!.currency} ${service.amount.toFixed(2)}
                </td>
                <td style="text-align: right; padding: 0.75rem; color: var(--text-secondary);">
                  ${percentage}%
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
        <tfoot>
          <tr style="border-top: 2px solid var(--border-color); font-weight: 700;">
            <td style="padding: 0.75rem;">Total</td>
            <td style="text-align: right; padding: 0.75rem;">
              ${this.costData.currency} ${this.costData.total.toFixed(2)}
            </td>
            <td style="text-align: right; padding: 0.75rem;">100%</td>
          </tr>
        </tfoot>
      </table>
    `;

    this.servicesTableElement.innerHTML = tableHtml;
  }

  private renderChart(): void {
    if (!this.costData || this.costData.services.length === 0) {
      this.chartContainer.innerHTML = '<p class="text-muted text-center">No data to display</p>';
      return;
    }

    // Sort services by cost (descending) and take top 10
    const sortedServices = [...this.costData.services]
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 10);

    const maxAmount = Math.max(...sortedServices.map(s => s.amount));

    // Create simple bar chart
    const chartHtml = sortedServices.map(service => {
      const percentage = maxAmount > 0 ? (service.amount / maxAmount * 100) : 0;
      const barColor = this.getBarColor(service.service);

      return `
        <div style="margin-bottom: 1rem;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 0.25rem;">
            <span style="font-weight: 500;">${this.escapeHtml(service.service)}</span>
            <span style="font-weight: 600; color: var(--primary-color);">
              ${this.costData!.currency} ${service.amount.toFixed(2)}
            </span>
          </div>
          <div style="background-color: var(--border-color); border-radius: 0.25rem; height: 24px; overflow: hidden;">
            <div style="
              background-color: ${barColor};
              height: 100%;
              width: ${percentage}%;
              transition: width 0.3s ease;
              display: flex;
              align-items: center;
              padding-left: 0.5rem;
              color: white;
              font-size: 0.875rem;
              font-weight: 500;
            ">
              ${percentage.toFixed(1)}%
            </div>
          </div>
        </div>
      `;
    }).join('');

    this.chartContainer.innerHTML = chartHtml;
  }

  private getBarColor(serviceName: string): string {
    // Assign colors based on service name
    const colors: Record<string, string> = {
      'Lambda': '#FF9900',
      'DynamoDB': '#4053D6',
      'S3': '#569A31',
      'Bedrock': '#FF4F8B',
      'API Gateway': '#FF9900',
      'CloudWatch': '#FF4F8B',
      'Cost Explorer': '#4053D6',
    };

    return colors[serviceName] || 'var(--primary-color)';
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
    this.refreshButton.disabled = loading;
    this.periodSelector.disabled = loading;

    if (loading) {
      this.refreshButton.innerHTML = '<div class="loading"></div>';
      this.totalCostElement.innerHTML = '<div class="loading-container"><div class="loading"></div></div>';
      this.servicesTableElement.innerHTML = '<div class="loading-container"><div class="loading"></div></div>';
      this.chartContainer.innerHTML = '<div class="loading-container"><div class="loading"></div></div>';
    } else {
      this.refreshButton.textContent = 'Refresh';
    }
  }

  private escapeHtml(text: string): string {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
}
