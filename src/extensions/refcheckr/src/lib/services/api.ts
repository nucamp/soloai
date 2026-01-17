export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:1337';

export interface ClaimData {
    text: string;
    sourceUrl: string;
    timestamp: number;
}

export const api = {
    /**
     * Captures a claim and sends it to the Strapi backend.
     * Corresponds to Day 1: "Data Capture and Persistence"
     */
    async captureClaim(data: ClaimData): Promise<boolean> {
        console.log('[RefCheckr] Capturing claim:', data);

        try {
            const response = await fetch(`${API_URL}/api/claims`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    // 'Authorization': `Bearer ${token}` // TODO: Day 3 Auth
                },
                body: JSON.stringify({ data })
            });

            if (!response.ok) {
                console.error('[RefCheckr] Failed to capture claim:', response.statusText);
                return false;
            }

            const result = await response.json();
            console.log('[RefCheckr] Claim captured successfully:', result);
            return true;
        } catch (error) {
            console.error('[RefCheckr] Error capturing claim:', error);
            return false;
        }
    }
};
