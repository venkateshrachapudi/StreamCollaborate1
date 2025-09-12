# Overview

StreamConnect is a professional open-source video conferencing platform built for real-time collaboration. It provides high-quality video meetings, screen sharing, chat functionality, and comprehensive meeting management. The application follows a modern full-stack architecture with React frontend, Express.js backend, PostgreSQL database, and real-time WebSocket communication.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend Architecture
- **React with TypeScript**: Main UI framework using functional components and hooks
- **Shadcn/ui Component Library**: Comprehensive set of accessible, customizable UI components built on Radix UI primitives
- **TailwindCSS**: Utility-first CSS framework with custom design system supporting light/dark themes
- **Vite**: Build tool and development server for fast hot module replacement
- **TanStack Query**: Data fetching and state management for API calls with caching and synchronization
- **Wouter**: Lightweight client-side routing library

## Backend Architecture
- **Express.js with TypeScript**: RESTful API server with middleware for authentication, logging, and error handling
- **WebSocket Server**: Real-time communication for meeting events, chat messages, and participant updates
- **Session-based Authentication**: Replit OIDC integration with secure session management
- **Drizzle ORM**: Type-safe database operations with schema migrations

## Data Storage
- **PostgreSQL**: Primary database using Neon serverless for scalability
- **Database Schema**: Comprehensive data model including users, meetings, participants, chat messages, and session storage
- **Connection Pooling**: Efficient database connections using connection pools

## Authentication & Authorization
- **Replit OIDC**: Single sign-on integration with OpenID Connect
- **Session Management**: Secure server-side sessions with PostgreSQL storage
- **Route Protection**: Middleware-based authentication checks for API endpoints and WebSocket connections

## Real-time Communication
- **WebSocket Integration**: Bidirectional communication for live meeting features
- **Event-driven Architecture**: Message-based system for participant updates, chat, and meeting state changes
- **Connection Management**: Automatic reconnection and connection state handling

## Design System
- **Theme Support**: Dark/light mode with CSS custom properties
- **Component Variants**: Consistent styling using class-variance-authority
- **Responsive Design**: Mobile-first approach with adaptive layouts
- **Accessibility**: ARIA compliant components with keyboard navigation support

# External Dependencies

- **Neon Database**: Serverless PostgreSQL hosting with connection pooling
- **Replit Authentication**: OIDC provider for user authentication and authorization
- **Radix UI Primitives**: Headless UI components for accessibility and interaction patterns
- **Google Fonts**: Typography using Inter font family for optimal readability
- **WebSocket Protocol**: Native browser WebSocket API for real-time communication
- **OpenID Connect**: Standard authentication protocol for secure user sessions