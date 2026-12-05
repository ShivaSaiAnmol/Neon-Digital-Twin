import api from './api';

const twinService = {
    // Get Twin Profile
    getProfile: async () => {
        const response = await api.get('/twin/profile');
        return response.data;
    },

    // Update Twin Profile
    updateProfile: async (profileData: any) => {
        const response = await api.post('/twin/profile', profileData);
        return response.data;
    },

    // Run Simulation
    simulate: async (scenario: string) => {
        const response = await api.post('/twin/simulate', { scenario });
        return response.data;
    },

    // Chat with Twin (requires sessionId)
    chat: async (message: string, sessionId: string) => {
        const response = await api.post('/twin/chat', { message, sessionId });
        return response.data;
    },

    // Get Chat History for a session
    getHistory: async (sessionId: string) => {
        const response = await api.get('/twin/chat/history', { params: { sessionId } });
        return response.data;
    },

    // Get all sessions (sidebar list)
    getSessions: async () => {
        const response = await api.get('/twin/chat/sessions');
        return response.data;
    },

    // Clear Chat History for a session
    clearHistory: async (sessionId: string) => {
        const response = await api.delete('/twin/chat/history', { data: { sessionId } });
        return response.data;
    }
};

export default twinService;
