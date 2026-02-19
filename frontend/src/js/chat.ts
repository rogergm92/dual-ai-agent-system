// Chat interface logic for conversational agent

import { apiClient, ApiError } from './api-client';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export class ChatInterface {
  private messages: Message[] = [];
  private sessionId: string | null = null;
  private userId: string;
  private messagesContainer: HTMLElement;
  private messageInput: HTMLTextAreaElement;
  private sendButton: HTMLButtonElement;
  private isLoading: boolean = false;

  constructor(
    messagesContainerId: string,
    messageInputId: string,
    sendButtonId: string,
    userId: string
  ) {
    this.messagesContainer = document.getElementById(messagesContainerId) as HTMLElement;
    this.messageInput = document.getElementById(messageInputId) as HTMLTextAreaElement;
    this.sendButton = document.getElementById(sendButtonId) as HTMLButtonElement;
    this.userId = userId;

    this.setupEventListeners();
    this.loadSessionFromStorage();
  }

  private setupEventListeners(): void {
    // Send button click
    this.sendButton.addEventListener('click', () => this.sendMessage());

    // Enter key to send (Shift+Enter for new line)
    this.messageInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      }
    });
  }

  private loadSessionFromStorage(): void {
    // Load session ID and messages from localStorage
    const storedSessionId = localStorage.getItem('chat_session_id');
    const storedMessages = localStorage.getItem('chat_messages');

    if (storedSessionId) {
      this.sessionId = storedSessionId;
    }

    if (storedMessages) {
      try {
        this.messages = JSON.parse(storedMessages);
        this.renderMessages();
      } catch (error) {
        console.error('Failed to load messages from storage:', error);
      }
    }
  }

  private saveSessionToStorage(): void {
    if (this.sessionId) {
      localStorage.setItem('chat_session_id', this.sessionId);
    }
    localStorage.setItem('chat_messages', JSON.stringify(this.messages));
  }

  async sendMessage(): Promise<void> {
    const message = this.messageInput.value.trim();
    
    if (!message || this.isLoading) {
      return;
    }

    // Add user message to UI
    this.addMessage('user', message);
    this.messageInput.value = '';
    this.setLoading(true);

    try {
      // Send message to API
      const response = await apiClient.sendMessage(
        this.userId,
        message,
        this.sessionId || undefined
      );

      // Update session ID if this is the first message
      if (!this.sessionId) {
        this.sessionId = response.session_id;
      }

      // Add assistant response to UI
      this.addMessage('assistant', response.response, response.timestamp);
      
      // Save to localStorage
      this.saveSessionToStorage();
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

  private addMessage(role: 'user' | 'assistant', content: string, timestamp?: string): void {
    const message: Message = {
      role,
      content,
      timestamp: timestamp || new Date().toISOString(),
    };

    this.messages.push(message);
    this.renderMessage(message);
    this.scrollToBottom();
  }

  private renderMessages(): void {
    this.messagesContainer.innerHTML = '';
    this.messages.forEach(message => this.renderMessage(message));
    this.scrollToBottom();
  }

  private renderMessage(message: Message): void {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message message-${message.role}`;
    
    const time = new Date(message.timestamp).toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    });

    messageDiv.innerHTML = `
      <div class="message-header">
        <strong>${message.role === 'user' ? 'You' : 'Assistant'}</strong>
        <span class="message-time">${time}</span>
      </div>
      <div class="message-content">${this.escapeHtml(message.content)}</div>
    `;

    this.messagesContainer.appendChild(messageDiv);
  }

  private showError(errorMessage: string): void {
    const errorDiv = document.createElement('div');
    errorDiv.className = 'error-message';
    errorDiv.textContent = errorMessage;
    this.messagesContainer.appendChild(errorDiv);
    this.scrollToBottom();

    // Remove error after 5 seconds
    setTimeout(() => {
      errorDiv.remove();
    }, 5000);
  }

  private setLoading(loading: boolean): void {
    this.isLoading = loading;
    this.sendButton.disabled = loading;
    this.messageInput.disabled = loading;

    if (loading) {
      this.sendButton.innerHTML = '<div class="loading"></div>';
    } else {
      this.sendButton.textContent = 'Send';
    }
  }

  private scrollToBottom(): void {
    this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
  }

  private escapeHtml(text: string): string {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML.replace(/\n/g, '<br>');
  }

  clearSession(): void {
    this.messages = [];
    this.sessionId = null;
    localStorage.removeItem('chat_session_id');
    localStorage.removeItem('chat_messages');
    this.messagesContainer.innerHTML = '<p class="text-muted text-center">Start a new conversation</p>';
  }
}
