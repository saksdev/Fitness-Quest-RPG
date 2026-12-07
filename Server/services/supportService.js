const mongoose = require('mongoose');
const User = require('../models/User');
const { SupportTicket, SUPPORT_STATUSES } = require('../models/SupportTicket');
const { leanIfSupported } = require('../utils/leanHelper');
const { ErrorHandler } = require('../utils/errorhandler');

function validateMessageText(rawText, fieldName = 'Message') {
  const clean = String(rawText || '').trim();
  if (!clean) {
    throw new ErrorHandler(`${fieldName} is required`, 400);
  }
  if (clean.length > 2000) {
    throw new ErrorHandler(`${fieldName} must be at most 2000 characters`, 400);
  }
  return clean;
}

async function createUserTicket(userId, { subject, message }) {
  const cleanSubject = String(subject || '').trim();
  if (cleanSubject.length < 2 || cleanSubject.length > 120) {
    throw new ErrorHandler('Subject must be between 2 and 120 characters', 400);
  }
  const cleanMessage = validateMessageText(message, 'Message');

  const user = await User.findById(userId).select('name username');
  if (!user) throw new ErrorHandler('User not found', 404);

  const now = new Date();
  const ticket = new SupportTicket({
    user: user._id,
    userName: user.name,
    username: user.username,
    subject: cleanSubject,
    status: 'open',
    messages: [
      {
        sender: user._id,
        senderRole: 'user',
        senderName: user.name,
        body: cleanMessage,
        createdAt: now,
      },
    ],
    lastMessageAt: now,
    unreadByAdmin: true,
    unreadByUser: false,
  });

  await ticket.save();
  return ticket;
}

async function listUserTickets(userId) {
  const tickets = await leanIfSupported(
    SupportTicket.find({ user: userId }).sort({
      lastMessageAt: -1,
    })
  );
  const unreadCount = tickets.filter((t) => t.unreadByUser).length;
  return { tickets, unreadCount };
}

async function getUserTicketById(userId, ticketId) {
  if (!mongoose.Types.ObjectId.isValid(ticketId)) {
    throw new ErrorHandler('Invalid ticket ID', 400);
  }
  const ticket = await SupportTicket.findOne({ _id: ticketId, user: userId });
  if (!ticket) throw new ErrorHandler('Support conversation not found', 404);

  if (ticket.unreadByUser) {
    ticket.unreadByUser = false;
    await ticket.save();
  }
  return ticket;
}

async function addUserMessage(userId, ticketId, { message }) {
  if (!mongoose.Types.ObjectId.isValid(ticketId)) {
    throw new ErrorHandler('Invalid ticket ID', 400);
  }
  const cleanMessage = validateMessageText(message, 'Message');

  const [user, ticket] = await Promise.all([
    User.findById(userId).select('name username'),
    SupportTicket.findOne({ _id: ticketId, user: userId }),
  ]);

  if (!user) throw new ErrorHandler('User not found', 404);
  if (!ticket) throw new ErrorHandler('Support conversation not found', 404);

  const now = new Date();
  ticket.messages.push({
    sender: user._id,
    senderRole: 'user',
    senderName: user.name,
    body: cleanMessage,
    createdAt: now,
  });
  ticket.status = 'open';
  ticket.lastMessageAt = now;
  ticket.unreadByAdmin = true;
  ticket.unreadByUser = false;

  await ticket.save();
  return ticket;
}

async function listAdminTickets({ status } = {}) {
  const filter = {};
  if (status && SUPPORT_STATUSES.includes(status)) {
    filter.status = status;
  }
  const tickets = await leanIfSupported(
    SupportTicket.find(filter).sort({
      unreadByAdmin: -1,
      lastMessageAt: -1,
    })
  );
  const unreadCount = tickets.filter((t) => t.unreadByAdmin).length;
  return { tickets, unreadCount };
}

async function getAdminTicketById(ticketId) {
  if (!mongoose.Types.ObjectId.isValid(ticketId)) {
    throw new ErrorHandler('Invalid ticket ID', 400);
  }
  const ticket = await SupportTicket.findById(ticketId);
  if (!ticket) throw new ErrorHandler('Support conversation not found', 404);

  if (ticket.unreadByAdmin) {
    ticket.unreadByAdmin = false;
    await ticket.save();
  }
  return ticket;
}

async function addAdminReply(adminUser, ticketId, { message }) {
  if (!mongoose.Types.ObjectId.isValid(ticketId)) {
    throw new ErrorHandler('Invalid ticket ID', 400);
  }
  const cleanMessage = validateMessageText(message, 'Reply');

  const ticket = await SupportTicket.findById(ticketId);
  if (!ticket) throw new ErrorHandler('Support conversation not found', 404);

  const now = new Date();
  ticket.messages.push({
    sender: adminUser._id,
    senderRole: 'admin',
    senderName: `${adminUser.name} (Team)`,
    body: cleanMessage,
    createdAt: now,
  });
  ticket.status = 'answered';
  ticket.lastMessageAt = now;
  ticket.unreadByAdmin = false;
  ticket.unreadByUser = true;

  await ticket.save();
  return ticket;
}

async function updateTicketStatus(ticketId, status) {
  if (!mongoose.Types.ObjectId.isValid(ticketId)) {
    throw new ErrorHandler('Invalid ticket ID', 400);
  }
  if (!SUPPORT_STATUSES.includes(status)) {
    throw new ErrorHandler(
      `Status must be one of: ${SUPPORT_STATUSES.join(', ')}`,
      400
    );
  }
  const ticket = await SupportTicket.findById(ticketId);
  if (!ticket) throw new ErrorHandler('Support conversation not found', 404);

  ticket.status = status;
  if (status === 'closed') {
    ticket.unreadByAdmin = false;
  }
  await ticket.save();
  return ticket;
}

module.exports = {
  createUserTicket,
  listUserTickets,
  getUserTicketById,
  addUserMessage,
  listAdminTickets,
  getAdminTicketById,
  addAdminReply,
  updateTicketStatus,
};
