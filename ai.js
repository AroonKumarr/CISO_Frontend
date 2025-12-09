// ========================================
// AIgilityX CISO Advisor - Complete Chat System
// Backend Integration + Voice Features + File Upload
// Updated with Qdrant Integration Support
// ========================================

// ✅ FIXED: Changed from port 4000 to 8000
const BACKEND_URL = 'https://ciso-backend-production.up.railway.app';

let recognition;
let isRecording = false;
let currentUtterance = null;
let conversationHistory = [];
let uploadedFiles = [];

// ========================================
// SPEECH RECOGNITION (Voice Input)
// ========================================

function initSpeechRecognition() {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = 'en-US';

        recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            const activeInput = document.querySelector('.chat-float-box:not([style*="display: none"]) input') || 
                               document.getElementById('chatInput');
            if (activeInput) {
                activeInput.value = transcript;
            }
            stopVoiceRecording();
        };

        recognition.onerror = (event) => {
            console.error('Speech recognition error:', event.error);
            showNotification('Voice input error: ' + event.error, 'error');
            stopVoiceRecording();
        };

        recognition.onend = () => {
            stopVoiceRecording();
        };
    }
}

function toggleVoiceRecording(buttonId = 'voiceBtn') {
    if (!recognition) {
        showNotification('Voice input is not supported in your browser', 'error');
        return;
    }

    if (isRecording) {
        stopVoiceRecording();
    } else {
        startVoiceRecording(buttonId);
    }
}

function startVoiceRecording(buttonId) {
    isRecording = true;
    const voiceBtn = document.getElementById(buttonId);
    if (voiceBtn) {
        voiceBtn.innerHTML = '<i class="fas fa-stop"></i>';
        voiceBtn.style.background = '#ef4444';
    }
    recognition.start();
    showNotification('Listening... Speak now', 'info');
}

function stopVoiceRecording() {
    isRecording = false;
    const voiceBtns = document.querySelectorAll('[id^="voiceBtn"]');
    voiceBtns.forEach(btn => {
        btn.innerHTML = '<i class="fas fa-microphone"></i>';
        btn.style.background = '';
    });
    if (recognition) {
        recognition.stop();
    }
}

// ========================================
// TEXT TO SPEECH (Voice Output)
// ========================================

function speakText(text, buttonElement) {
    if ('speechSynthesis' in window) {
        if (window.speechSynthesis.speaking) {
            window.speechSynthesis.cancel();
            buttonElement.innerHTML = '<i class="fas fa-volume-up"></i>';
            return;
        }

        currentUtterance = new SpeechSynthesisUtterance(text);
        currentUtterance.rate = 1.0;
        currentUtterance.pitch = 1.0;
        currentUtterance.volume = 1.0;

        buttonElement.innerHTML = '<i class="fas fa-stop"></i>';

        currentUtterance.onend = () => {
            buttonElement.innerHTML = '<i class="fas fa-volume-up"></i>';
        };

        window.speechSynthesis.speak(currentUtterance);
    } else {
        showNotification('Text-to-speech is not supported in your browser', 'error');
    }
}

function stopSpeaking() {
    if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
    }
}

// ========================================
// FILE UPLOAD FUNCTIONALITY
// ========================================

function triggerFileUpload(inputId) {
    const fileInput = document.getElementById(inputId);
    if (fileInput) {
        fileInput.click();
    }
}

async function handleFileUpload(event, city = 'islamabad') {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        await uploadFileToBackend(file, city);
    }

    // Clear the input so the same file can be uploaded again if needed
    event.target.value = '';
}

async function uploadFileToBackend(file, city = 'islamabad') {
    const formData = new FormData();
    formData.append('file', file);
    
    try {
        showNotification(`Uploading ${file.name}...`, 'info');
        
        const response = await fetch(`${BACKEND_URL}/upload/`, {
            method: 'POST',
            body: formData
        });
        
        if (!response.ok) {
            throw new Error('Upload failed');
        }
        
        const data = await response.json();
        
        if (data.chunks > 0) {
            showNotification(`✅ ${file.name} uploaded! ${data.chunks} chunks processed.`, 'success');
            uploadedFiles.push({
                name: file.name,
                chunks: data.chunks
            });
            
            // Add a message to chat showing the upload success
            const message = `📄 File uploaded: ${file.name} (${data.chunks} chunks processed)`;
            addMainMessage(message, 'bot');
            addFloatingMessage(message, 'bot');
        } else {
            showNotification(`⚠️ ${file.name} uploaded but no new content found.`, 'info');
        }
        
        return data;
    } catch (error) {
        console.error('Upload error:', error);
        showNotification(`❌ Failed to upload ${file.name}. Make sure backend is running on port 8000.`, 'error');
        return null;
    }
}

// ========================================
// FLOATING CHAT
// ========================================

function toggleFloatingChat() {
    const chatBox = document.getElementById('floatingChatBox');
    const chatBtn = document.getElementById('floatingChatBtn');
    
    if (chatBox && chatBtn) {
        if (chatBox.style.display === 'flex') {
            chatBox.style.display = 'none';
            chatBtn.style.display = 'flex';
        } else {
            chatBox.style.display = 'flex';
            chatBtn.style.display = 'none';
            const input = document.getElementById('floatInput');
            if (input) input.focus();
        }
    }
}

async function sendFloatingMessage() {
    const input = document.getElementById('floatInput');
    if (!input) return;
    
    const message = input.value.trim();
    if (!message) return;
    
    addFloatingMessage(message, 'user');
    input.value = '';
    
    addFloatingMessage('typing', 'bot');
    
    try {
        const data = await queryBackend(message);
        
        removeTypingIndicator();
        
        if (data && data.answer) {
            let response = data.answer;
            
            if (data.citations && data.citations.length > 0) {
                response += `\n\n📚 Sources: ${data.citations.join(', ')}`;
            }
            
            addFloatingMessage(response, 'bot');
        } else {
            throw new Error('Invalid response');
        }
    } catch (error) {
        removeTypingIndicator();
        console.error('Error:', error);
        addFloatingMessage('I apologize for the error. Please ensure the backend is running on port 8000 and try again.', 'bot');
    }
}

function addFloatingMessage(text, sender) {
    const messagesContainer = document.getElementById('floatMessages');
    if (!messagesContainer) return;
    
    const messageDiv = document.createElement('div');
    messageDiv.className = `msg ${sender}`;
    
    if (text === 'typing') {
        messageDiv.id = 'typingIndicator';
        messageDiv.innerHTML = `
            <div style="display: flex; gap: 4px; padding: 8px;">
                <div style="width: 8px; height: 8px; background: #64748b; border-radius: 50%; animation: typing 1.4s infinite;"></div>
                <div style="width: 8px; height: 8px; background: #64748b; border-radius: 50%; animation: typing 1.4s infinite 0.2s;"></div>
                <div style="width: 8px; height: 8px; background: #64748b; border-radius: 50%; animation: typing 1.4s infinite 0.4s;"></div>
            </div>
        `;
    } else {
        messageDiv.style.whiteSpace = 'pre-wrap';
        messageDiv.textContent = text;
        
        if (sender === 'bot') {
            const voiceBtn = document.createElement('button');
            voiceBtn.innerHTML = '<i class="fas fa-volume-up"></i>';
            voiceBtn.style.cssText = 'background: none; border: none; color: #3b82f6; cursor: pointer; padding: 4px 8px; margin-left: 8px; font-size: 12px;';
            voiceBtn.onclick = (e) => {
                e.stopPropagation();
                speakText(text, voiceBtn);
            };
            messageDiv.appendChild(voiceBtn);
        }
    }
    
    messagesContainer.appendChild(messageDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function handleFloatKey(event) {
    if (event.key === 'Enter') {
        sendFloatingMessage();
    }
}

function removeTypingIndicator() {
    const indicator = document.getElementById('typingIndicator');
    if (indicator) indicator.remove();
}

// ========================================
// MAIN CHAT SECTION
// ========================================

async function sendMessage() {
    const input = document.getElementById('chatInput');
    if (!input) return;
    
    const message = input.value.trim();
    if (!message) return;
    
    addMainMessage(message, 'user');
    input.value = '';
    
    showTypingIndicator();
    
    try {
        const data = await queryBackend(message);
        
        document.getElementById('typingIndicator')?.remove();
        
        if (data && data.answer) {
            let response = data.answer;
            
            if (data.citations && data.citations.length > 0) {
                response += `\n\n📚 Sources: ${data.citations.join(', ')}`;
            }
            
            addMainMessage(response, 'bot');
        } else {
            throw new Error('Invalid response');
        }
    } catch (error) {
        document.getElementById('typingIndicator')?.remove();
        console.error('Error:', error);
        addMainMessage('I encountered an error. Please verify the backend is running on port 8000 and try again.', 'bot');
    }
}

function addMainMessage(text, sender) {
    const container = document.getElementById('chatMessages');
    if (!container) return;
    
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${sender}`;
    messageDiv.style.cssText = 'margin-bottom: 1rem; display: flex; ' + (sender === 'user' ? 'justify-content: flex-end;' : '');
    
    const bubble = document.createElement('div');
    bubble.style.cssText = `
        max-width: 70%;
        padding: 12px 16px;
        border-radius: 12px;
        white-space: pre-wrap;
        ${sender === 'user' ? 
            'background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white;' : 
            'background: white; border: 1px solid #e2e8f0; color: #1e293b;'}
    `;
    bubble.textContent = text;
    
    messageDiv.appendChild(bubble);
    
    if (sender === 'bot') {
        const actions = document.createElement('div');
        actions.style.cssText = 'display: flex; gap: 8px; margin-top: 8px;';
        
        const voiceBtn = document.createElement('button');
        voiceBtn.innerHTML = '<i class="fas fa-volume-up"></i> Listen';
        voiceBtn.style.cssText = 'background: none; border: none; color: #3b82f6; cursor: pointer; padding: 4px 8px; border-radius: 4px; font-size: 14px;';
        voiceBtn.onclick = () => speakText(text, voiceBtn);
        
        const copyBtn = document.createElement('button');
        copyBtn.innerHTML = '<i class="fas fa-copy"></i> Copy';
        copyBtn.style.cssText = 'background: none; border: none; color: #64748b; cursor: pointer; padding: 4px 8px; border-radius: 4px; font-size: 14px;';
        copyBtn.onclick = () => {
            navigator.clipboard.writeText(text);
            showNotification('Copied to clipboard!', 'success');
        };
        
        actions.appendChild(voiceBtn);
        actions.appendChild(copyBtn);
        messageDiv.appendChild(actions);
    }
    
    container.appendChild(messageDiv);
    container.scrollTop = container.scrollHeight;
}

function showTypingIndicator() {
    const container = document.getElementById('chatMessages');
    if (!container) return;
    
    const indicator = document.createElement('div');
    indicator.id = 'typingIndicator';
    indicator.innerHTML = `
        <div style="display: inline-flex; gap: 4px; padding: 12px 16px; background: white; border-radius: 12px; border: 1px solid #e2e8f0;">
            <div style="width: 8px; height: 8px; background: #64748b; border-radius: 50%; animation: typing 1.4s infinite;"></div>
            <div style="width: 8px; height: 8px; background: #64748b; border-radius: 50%; animation: typing 1.4s infinite 0.2s;"></div>
            <div style="width: 8px; height: 8px; background: #64748b; border-radius: 50%; animation: typing 1.4s infinite 0.4s;"></div>
        </div>
    `;
    container.appendChild(indicator);
    container.scrollTop = container.scrollHeight;
}

function handleMainKey(event) {
    if (event.key === 'Enter') {
        sendMessage();
    }
}

// ========================================
// BACKEND INTEGRATION
// ========================================

async function queryBackend(question, topK = 5, scoreThreshold = 0.3) {
    try {
        const formData = new FormData();
        formData.append('question', question);
        formData.append('top_k', topK);
        formData.append('score_threshold', scoreThreshold);
        
        console.log('Sending query to backend:', BACKEND_URL);
        
        const response = await fetch(`${BACKEND_URL}/query/`, {
            method: 'POST',
            body: formData
        });
        
        if (!response.ok) {
            throw new Error(`Query failed with status: ${response.status}`);
        }
        
        const data = await response.json();
        console.log('Backend response:', data);
        return data;
    } catch (error) {
        console.error('Query error:', error);
        throw error;
    }
}

async function testBackendConnection() {
    try {
        console.log('Testing backend connection at:', BACKEND_URL);
        const response = await fetch(`${BACKEND_URL}/health`);
        if (response.ok) {
            const data = await response.json();
            console.log('✅ Backend connection successful!', data);
            showNotification('Connected to backend successfully!', 'success');
        } else {
            throw new Error('Backend not responding');
        }
    } catch (error) {
        console.error('❌ Backend connection failed:', error);
        showNotification('Cannot connect to backend on port 8000. Please start the server.', 'error');
    }
}

// ========================================
// UTILITY FUNCTIONS
// ========================================

function toggleTheme() {
    document.body.classList.toggle('dark-theme');
    const themeBtn = document.querySelector('.theme-toggle');
    if (themeBtn) {
        themeBtn.textContent = document.body.classList.contains('dark-theme') ? '☀️' : '🌙';
    }
}

function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        background: ${type === 'error' ? '#ef4444' : type === 'success' ? '#10b981' : '#3b82f6'};
        color: white;
        padding: 12px 20px;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        z-index: 10000;
        animation: slideIn 0.3s ease;
        max-width: 300px;
    `;
    notification.textContent = message;
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.remove();
    }, 3000);
}

function closeCustomGPTModal() {
    const modal = document.getElementById('customGPTModal');
    if (modal) modal.style.display = 'none';
}

function checkPassword() {
    const password = document.getElementById('passwordInput').value;
    const correctPassword = 'aigilityx2024';
    
    if (password === correctPassword) {
        document.getElementById('passwordModal').style.display = 'none';
        document.getElementById('app').classList.remove('hidden');
    } else {
        document.getElementById('passwordError').classList.remove('hidden');
    }
}

// ========================================
// INITIALIZATION
// ========================================

document.addEventListener('DOMContentLoaded', function() {
    console.log('🚀 Initializing AIgilityX CISO Advisor...');
    console.log('Backend URL:', BACKEND_URL);
    
    // Initialize speech recognition
    initSpeechRecognition();
    
    // Test backend connection
    testBackendConnection();
    
    // Add control buttons to main chat
    const chatInputWrapper = document.getElementById('chatInputWrapper');
    if (chatInputWrapper && !document.getElementById('mainVoiceBtn')) {
        const sendBtn = chatInputWrapper.querySelector('.send-btn');
        
        // Voice button
        const voiceBtn = document.createElement('button');
        voiceBtn.id = 'mainVoiceBtn';
        voiceBtn.className = 'control-btn';
        voiceBtn.innerHTML = '<i class="fas fa-microphone"></i>';
        voiceBtn.title = 'Voice Input';
        voiceBtn.onclick = () => toggleVoiceRecording('mainVoiceBtn');
        
        // Upload button
        const uploadBtn = document.createElement('button');
        uploadBtn.id = 'mainUploadBtn';
        uploadBtn.className = 'control-btn';
        uploadBtn.innerHTML = '<i class="fas fa-paperclip"></i>';
        uploadBtn.title = 'Upload File';
        uploadBtn.onclick = () => triggerFileUpload('mainFileInput');
        
        // Hidden file input
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.id = 'mainFileInput';
        fileInput.accept = '.pdf,.txt,.csv,.xlsx,.xls,.docx';
        fileInput.multiple = true;
        fileInput.style.display = 'none';
        fileInput.onchange = (e) => handleFileUpload(e);
        
        if (sendBtn) {
            chatInputWrapper.insertBefore(uploadBtn, sendBtn);
            chatInputWrapper.insertBefore(voiceBtn, sendBtn);
            chatInputWrapper.appendChild(fileInput);
        }
    }
    
    // Add control buttons to floating chat
    const floatInput = document.querySelector('.chat-float-input');
    if (floatInput && !document.getElementById('floatVoiceBtn')) {
        const sendBtn = floatInput.querySelector('button');
        
        // Voice button
        const voiceBtn = document.createElement('button');
        voiceBtn.id = 'floatVoiceBtn';
        voiceBtn.innerHTML = '<i class="fas fa-microphone"></i>';
        voiceBtn.className = 'float-control-btn';
        voiceBtn.title = 'Voice Input';
        voiceBtn.onclick = () => toggleVoiceRecording('floatVoiceBtn');
        
        // Upload button
        const uploadBtn = document.createElement('button');
        uploadBtn.id = 'floatUploadBtn';
        uploadBtn.innerHTML = '<i class="fas fa-paperclip"></i>';
        uploadBtn.className = 'float-control-btn';
        uploadBtn.title = 'Upload File';
        uploadBtn.onclick = () => triggerFileUpload('floatFileInput');
        
        // Hidden file input
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.id = 'floatFileInput';
        fileInput.accept = '.pdf,.txt,.csv,.xlsx,.xls,.docx';
        fileInput.multiple = true;
        fileInput.style.display = 'none';
        fileInput.onchange = (e) => handleFileUpload(e);
        
        if (sendBtn) {
            floatInput.insertBefore(uploadBtn, sendBtn);
            floatInput.insertBefore(voiceBtn, sendBtn);
            floatInput.appendChild(fileInput);
        }
    }
    
    // Hide floating chat initially
    const floatingChatBox = document.getElementById('floatingChatBox');
    if (floatingChatBox) {
        floatingChatBox.style.display = 'none';
    }
    
    console.log('✅ AIgilityX CISO Advisor initialized successfully!');
});

// Stop speaking when page closes
window.addEventListener('beforeunload', stopSpeaking);