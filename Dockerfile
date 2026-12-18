# Production Dockerfile for NSS Portal
FROM node:22-alpine

WORKDIR /app

# Set production environment
ENV NODE_ENV=production
ENV PORT=3001

# Copy package descriptors
COPY package*.json ./

# Copy all application files
COPY . .

# Expose server port
EXPOSE 3001

# Run the NSS Portal server
CMD ["node", "server.js"]
