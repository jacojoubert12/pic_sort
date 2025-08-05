#!/bin/bash

# Start the backend server
echo "Starting backend server on port 3000..."
cd /home/ai/proj/scratch/utils/img_compare/image-compare && node server.js &
BACKEND_PID=$!

# Give backend a moment to start
sleep 2

# Install React dependencies if needed
echo "Checking React app dependencies..."
cd /home/ai/proj/scratch/utils/img_compare/image-compare-react
if [ ! -d "node_modules" ]; then
    echo "Installing React app dependencies..."
    npm install
fi

# Start the React frontend
echo "Starting React frontend on port 5173..."
npm run dev &
FRONTEND_PID=$!

echo "Backend PID: $BACKEND_PID"
echo "Frontend PID: $FRONTEND_PID"
echo ""
echo "Image Compare app is running!"
echo "Backend API: http://localhost:3000"
echo "Frontend UI: http://localhost:5173"
echo ""
echo "Press Ctrl+C to stop both servers"

# Wait for Ctrl+C
trap "echo 'Stopping servers...'; kill $BACKEND_PID $FRONTEND_PID; exit" INT
wait