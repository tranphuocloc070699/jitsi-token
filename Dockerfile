# Use official Node.js LTS image
FROM node:20-alpine

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install --production

# Copy application files
COPY . .

# Expose port 3003
EXPOSE 3003

# Set environment variable for port
ENV PORT=3003

# Start the application
CMD ["node", "server.js"]
