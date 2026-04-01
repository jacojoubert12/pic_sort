#!/bin/bash

# Check for flags
DEV_MODE=false
LOCALHOST_ONLY=false

for arg in "$@"; do
    case "$arg" in
        --dev)
            DEV_MODE=true
            ;;
        -l|--localhost)
            LOCALHOST_ONLY=true
            ;;
    esac
done

# Start the backend server
if [ "$LOCALHOST_ONLY" = true ]; then
    echo "Starting backend server on port 4000 (localhost only)..."
    cd /home/ai/proj/scratch/utils/img_compare/image-compare-v2 && node server.js --localhost &
else
    echo "Starting backend server on port 4000 (network access enabled)..."
    cd /home/ai/proj/scratch/utils/img_compare/image-compare-v2 && node server.js &
fi
BACKEND_PID=$!

# Give backend a moment to start
sleep 2

# Install React dependencies if needed
echo "Checking React app dependencies..."
cd /home/ai/proj/scratch/utils/img_compare/image-compare-v2/frontend
if [ ! -d "node_modules" ]; then
    echo "Installing React app dependencies..."
    npm install
fi

# Start the React frontend
if [ "$DEV_MODE" = true ]; then
    if [ "$LOCALHOST_ONLY" = true ]; then
        echo "Starting React frontend in development mode (localhost only) on port 5173..."
        npm run dev -- --host localhost &
    else
        echo "Starting React frontend in development mode (network access enabled) on port 5173..."
        npm run dev &
    fi
else
    if [ "$LOCALHOST_ONLY" = true ]; then
        echo "Starting React frontend in production mode (localhost only) on port 5173..."
        npm run build && npm run preview -- --host localhost &
    else
        echo "Starting React frontend in production mode (network access enabled) on port 5173..."
        npm run build && npm run preview &
    fi
fi
FRONTEND_PID=$!

echo "Backend PID: $BACKEND_PID"
echo "Frontend PID: $FRONTEND_PID"
echo ""

# Get the IP address and hostname
IP_ADDR=$(hostname -I | awk '{print $1}')
HOSTNAME=$(hostname)

echo "Image Compare V2 app is running!"
echo ""
if [ "$DEV_MODE" = true ]; then
    echo "Mode: DEVELOPMENT"
else
    echo "Mode: PRODUCTION"
fi
if [ "$LOCALHOST_ONLY" = true ]; then
    echo "Network: LOCALHOST ONLY"
else
    echo "Network: ALL INTERFACES"
fi
echo ""
echo "Access locally:"
echo "  Backend API: http://localhost:4000"
echo "  Frontend UI: http://localhost:5173"
if [ "$LOCALHOST_ONLY" = false ]; then
    echo ""
    echo "Access from other devices on your network:"
    echo "  Backend API: http://${HOSTNAME}:4000 or http://${IP_ADDR}:4000"
    echo "  Frontend UI: http://${HOSTNAME}:5173 or http://${IP_ADDR}:5173"
fi
echo ""
echo "Press Ctrl+C to stop both servers"

# Wait for Ctrl+C
trap "echo 'Stopping servers...'; kill $BACKEND_PID $FRONTEND_PID; exit" INT
wait
