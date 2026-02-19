/**
 * Conversation service handles business logic for special commands
 * like note-taking, order management, table generation, and item counting
 */

interface Note {
  id: string;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
}

interface Order {
  id: string;
  items: string[];
  status: 'pending' | 'processing' | 'completed' | 'cancelled';
  total: number;
  created_at: string;
  updated_at: string;
}

// In-memory storage for POC (would use DynamoDB in production)
const notes: Map<string, Note> = new Map();
const orders: Map<string, Order> = new Map();

/**
 * Validates input data before processing
 */
export function validateInput(data: any, requiredFields: string[]): boolean {
  if (!data || typeof data !== 'object') {
    return false;
  }

  for (const field of requiredFields) {
    if (!(field in data) || data[field] === undefined || data[field] === null || data[field] === '') {
      return false;
    }
  }

  return true;
}

/**
 * Creates a new note
 */
export function createNote(title: string, content: string): Note {
  if (!validateInput({ title, content }, ['title', 'content'])) {
    throw new Error('Invalid input: title and content are required');
  }

  const id = `note_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  const now = new Date().toISOString();

  const note: Note = {
    id,
    title,
    content,
    created_at: now,
    updated_at: now,
  };

  notes.set(id, note);
  return note;
}

/**
 * Retrieves a note by ID
 */
export function getNote(id: string): Note | null {
  if (!validateInput({ id }, ['id'])) {
    throw new Error('Invalid input: id is required');
  }

  return notes.get(id) || null;
}

/**
 * Retrieves all notes
 */
export function getAllNotes(): Note[] {
  return Array.from(notes.values());
}

/**
 * Updates an existing note
 */
export function updateNote(id: string, title?: string, content?: string): Note {
  if (!validateInput({ id }, ['id'])) {
    throw new Error('Invalid input: id is required');
  }

  const note = notes.get(id);
  if (!note) {
    throw new Error(`Note with id ${id} not found`);
  }

  if (title !== undefined) {
    note.title = title;
  }
  if (content !== undefined) {
    note.content = content;
  }
  note.updated_at = new Date().toISOString();

  notes.set(id, note);
  return note;
}

/**
 * Deletes a note by ID
 */
export function deleteNote(id: string): boolean {
  if (!validateInput({ id }, ['id'])) {
    throw new Error('Invalid input: id is required');
  }

  return notes.delete(id);
}

/**
 * Creates a new order
 */
export function createOrder(items: string[], total: number): Order {
  if (!validateInput({ items, total }, ['items', 'total'])) {
    throw new Error('Invalid input: items and total are required');
  }

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Invalid input: items must be a non-empty array');
  }

  const id = `order_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  const now = new Date().toISOString();

  const order: Order = {
    id,
    items,
    status: 'pending',
    total,
    created_at: now,
    updated_at: now,
  };

  orders.set(id, order);
  return order;
}

/**
 * Retrieves an order by ID
 */
export function getOrder(id: string): Order | null {
  if (!validateInput({ id }, ['id'])) {
    throw new Error('Invalid input: id is required');
  }

  return orders.get(id) || null;
}

/**
 * Retrieves all orders
 */
export function getAllOrders(): Order[] {
  return Array.from(orders.values());
}

/**
 * Updates order status
 */
export function updateOrderStatus(
  id: string,
  status: 'pending' | 'processing' | 'completed' | 'cancelled'
): Order {
  if (!validateInput({ id, status }, ['id', 'status'])) {
    throw new Error('Invalid input: id and status are required');
  }

  const order = orders.get(id);
  if (!order) {
    throw new Error(`Order with id ${id} not found`);
  }

  order.status = status;
  order.updated_at = new Date().toISOString();

  orders.set(id, order);
  return order;
}

/**
 * Generates a table from data
 */
export function generateTable(headers: string[], rows: string[][]): string {
  if (!validateInput({ headers, rows }, ['headers', 'rows'])) {
    throw new Error('Invalid input: headers and rows are required');
  }

  if (!Array.isArray(headers) || headers.length === 0) {
    throw new Error('Invalid input: headers must be a non-empty array');
  }

  if (!Array.isArray(rows)) {
    throw new Error('Invalid input: rows must be an array');
  }

  // Calculate column widths
  const colWidths = headers.map((header, i) => {
    const maxRowWidth = rows.reduce((max, row) => {
      const cellWidth = row[i]?.toString().length || 0;
      return Math.max(max, cellWidth);
    }, 0);
    return Math.max(header.length, maxRowWidth);
  });

  // Build table
  const separator = colWidths.map((w) => '-'.repeat(w + 2)).join('+');
  const headerRow = headers.map((h, i) => h.padEnd(colWidths[i])).join(' | ');
  const dataRows = rows.map((row) =>
    row.map((cell, i) => (cell || '').toString().padEnd(colWidths[i])).join(' | ')
  );

  return [headerRow, separator, ...dataRows].join('\n');
}

/**
 * Counts items in a list or data structure
 */
export function countItems(items: any[]): number {
  if (!Array.isArray(items)) {
    throw new Error('Invalid input: items must be an array');
  }

  return items.length;
}
