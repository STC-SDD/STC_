/**
 * Dashboard JavaScript for Real-time Updates
 */

// Global variables
let websocket = null;
let currentFilter = 'all';
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 5;

// Initialize dashboard
document.addEventListener('DOMContentLoaded', function() {
    console.log('Dashboard initialized');
    initializeWebSocket();
    fetchInitialData();
});

// ========== WEBSOCKET CONNECTION ==========

function initializeWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    
    websocket = new WebSocket(wsUrl);
    
    websocket.onopen = function(event) {
        console.log('WebSocket connected');
        updateConnectionStatus(true);
        reconnectAttempts = 0;
    };
    
    websocket.onmessage = function(event) {
        const data = JSON.parse(event.data);
        updateDashboard(data);
    };
    
    websocket.onerror = function(error) {
        console.error('WebSocket error:', error);
        updateConnectionStatus(false);
    };
    
    websocket.onclose = function(event) {
        console.log('WebSocket disconnected');
        updateConnectionStatus(false);
        
        // Attempt to reconnect
        if (reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
            reconnectAttempts++;
            console.log(`Reconnecting... Attempt ${reconnectAttempts}`);
            setTimeout(initializeWebSocket, 3000);
        } else {
            console.log('Max reconnection attempts reached. Falling back to polling.');
            startPolling();
        }
    };
}

// ========== CONNECTION STATUS ==========

function updateConnectionStatus(connected) {
    const statusDot = document.getElementById('connectionStatus');
    const statusText = document.getElementById('connectionText');
    
    if (connected) {
        statusDot.classList.add('connected');
        statusText.textContent = 'Connected';
    } else {
        statusDot.classList.remove('connected');
        statusText.textContent = 'Disconnected';
    }
}

// ========== DATA FETCHING ==========

async function fetchInitialData() {
    try {
        const response = await fetch('/api/metrics');
        const data = await response.json();
        updateDashboard(data);
    } catch (error) {
        console.error('Error fetching initial data:', error);
        showError('Failed to load initial data');
    }
}

function startPolling() {
    setInterval(async () => {
        try {
            const response = await fetch('/api/metrics');
            const data = await response.json();
            updateDashboard(data);
        } catch (error) {
            console.error('Polling error:', error);
        }
    }, 5000); // Poll every 5 seconds
}

// ========== DASHBOARD UPDATE ==========

function updateDashboard(data) {
    // Update summary statistics
    updateSummaryStats(data.summary);
    
    // Update table
    updateSubtitlersTable(data.subtitlers);
    
    // Update footer stats
    updateFooterStats(data);
}

function updateSummaryStats(summary) {
    document.getElementById('totalSubtitlers').textContent = summary.total_subtitlers;
    document.getElementById('activeSubtitlers').textContent = summary.active_subtitlers;
    document.getElementById('completionRate').textContent = summary.completion_rate + '%';
    document.getElementById('avgAccuracy').textContent = summary.avg_accuracy + '%';
}

function updateSubtitlersTable(subtitlers) {
    const tableBody = document.getElementById('tableBody');
    
    // Filter subtitlers based on current filter
    const filteredSubtitlers = filterData(subtitlers);
    
    if (filteredSubtitlers.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="8" class="loading-cell">No subtitlers found</td>
            </tr>
        `;
        return;
    }
    
    tableBody.innerHTML = '';
    
    filteredSubtitlers.forEach(subtitler => {
        const row = createSubtitlerRow(subtitler);
        tableBody.appendChild(row);
    });
}

function createSubtitlerRow(subtitler) {
    const row = document.createElement('tr');
    
    // Add inactive class if not active
    if (!subtitler.active) {
        row.classList.add('inactive-row');
    }
    
    // Calculate progress
    const progressPercent = subtitler.assigned_segments > 0 
        ? Math.round((subtitler.completed_segments / subtitler.assigned_segments) * 100)
        : 0;
    
    // Determine accuracy badge class
    const accuracyClass = getAccuracyClass(subtitler.accuracy_score);
    
    row.innerHTML = `
        <td><strong>${subtitler.name}</strong></td>
        <td>${subtitler.language || 'French'}</td>
        <td>
            <span class="status-badge ${subtitler.active ? 'status-active' : 'status-inactive'}">
                ${subtitler.active ? '● Active' : '○ Inactive'}
            </span>
        </td>
        <td>
            <div class="progress-container">
                <div class="progress-text">${subtitler.completed_segments} / ${subtitler.assigned_segments} segments</div>
                <div class="progress-bar">
                    <div class="progress-fill" style="width: ${progressPercent}%"></div>
                </div>
            </div>
        </td>
        <td>
            <span class="metric-badge ${accuracyClass}">${subtitler.accuracy_score.toFixed(1)}%</span>
        </td>
        <td>${subtitler.avg_time_per_segment.toFixed(1)}s</td>
        <td>${subtitler.connection_time}</td>
        <td>${subtitler.last_activity}</td>
    `;
    
    return row;
}

function updateFooterStats(data) {
    document.getElementById('totalSegments').textContent = data.summary.total_segments;
    document.getElementById('completedSegments').textContent = data.summary.completed_segments;
    
    // Calculate average speed
    const avgSpeed = data.subtitlers.length > 0
        ? data.subtitlers.reduce((sum, s) => sum + s.avg_time_per_segment, 0) / data.subtitlers.length
        : 0;
    document.getElementById('avgSpeed').textContent = avgSpeed.toFixed(1) + 's';
}

// ========== HELPER FUNCTIONS ==========

function getAccuracyClass(accuracy) {
    if (accuracy >= 95) return 'high';
    if (accuracy >= 85) return 'medium';
    return 'low';
}

function filterData(subtitlers) {
    switch(currentFilter) {
        case 'active':
            return subtitlers.filter(s => s.active);
        case 'inactive':
            return subtitlers.filter(s => !s.active);
        default:
            return subtitlers;
    }
}

// ========== FILTER CONTROLS ==========

function filterSubtitlers(filter) {
    currentFilter = filter;
    
    // Update button states
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    event.target.classList.add('active');
    
    // Re-fetch and update display
    fetchInitialData();
}

// ========== ERROR HANDLING ==========

function showError(message) {
    const tableBody = document.getElementById('tableBody');
    tableBody.innerHTML = `
        <tr>
            <td colspan="8" class="loading-cell" style="color: #dc3545;">
                ⚠️ ${message}
            </td>
        </tr>
    `;
}

// ========== UTILITY FUNCTIONS ==========

// Format time ago
function timeAgo(dateString) {
    const date = new Date(dateString);
    const seconds = Math.floor((new Date() - date) / 1000);
    
    if (seconds < 60) return 'Just now';
    if (seconds < 3600) return Math.floor(seconds / 60) + ' min ago';
    if (seconds < 86400) return Math.floor(seconds / 3600) + ' hours ago';
    return Math.floor(seconds / 86400) + ' days ago';
}

// Export data (optional future feature)
function exportData() {
    console.log('Export functionality - to be implemented');
}
