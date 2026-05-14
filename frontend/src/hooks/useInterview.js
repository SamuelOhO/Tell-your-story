import { useState, useEffect } from 'react';
import { fetchWithTimeout } from '../utils/api';

const DEFAULT_QUESTION = '어린 시절 가장 기억에 남는 추억은 무엇인가요?';

function mapErrorType(status) {
    if (status === 422) return 'validation';
    if (status === 401 || status === 403) return 'auth';
    if (status >= 500) return 'server';
    return 'request';
}

async function buildApiError(response) {
    const type = mapErrorType(response.status);
    try {
        const body = await response.json();
        if (typeof body?.detail === 'string') return { type, message: body.detail };
        if (Array.isArray(body?.detail) && body.detail.length > 0) {
            return { type, message: '입력값 형식을 확인해주세요.' };
        }
    } catch {
        // Ignore JSON parsing errors
    }
    return { type, message: `요청 처리에 실패했습니다. (${response.status})` };
}

export function useInterview() {
    const [step, setStep] = useState('welcome');
    const [sessionId, setSessionId] = useState('');
    const [conversation, setConversation] = useState([]);
    const [currentQuestion, setCurrentQuestion] = useState(DEFAULT_QUESTION);
    const [isLoading, setIsLoading] = useState(false);
    const [isTranscribing, setIsTranscribing] = useState(false);
    const [isDraftLoading, setIsDraftLoading] = useState(false);
    const [errorState, setErrorState] = useState(null);
    const [lastAction, setLastAction] = useState('');
    const [draftText, setDraftText] = useState('');
    const [statusMessage, setStatusMessage] = useState('');

    const setTypedError = (type, message) => {
        setErrorState({ type, message });
    };

    const clearError = () => {
        setErrorState(null);
    };

    useEffect(() => {
        const savedSessionId = localStorage.getItem('story_session_id');
        if (savedSessionId) {
            handleRestoreSession(savedSessionId);
        }
    }, []);

    useEffect(() => {
        if (sessionId) {
            localStorage.setItem('story_session_id', sessionId);
        }
    }, [sessionId]);

    const handleRestoreSession = async (sid) => {
        setIsLoading(true);
        try {
            const response = await fetchWithTimeout(`/interview/session/${sid}`);
            if (response.ok) {
                const data = await response.json();
                setSessionId(data.session_id);
                setConversation(data.messages || []);
                setStep('interview');

                const draftResponse = await fetchWithTimeout(`/interview/draft/latest/${sid}`);
                if (draftResponse.ok) {
                    const draftData = await draftResponse.json();
                    setDraftText(draftData.draft || '');
                }
            } else {
                localStorage.removeItem('story_session_id');
            }
        } catch (error) {
            console.error('Failed to restore session:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const startInterview = async () => {
        clearError();
        setStatusMessage('');
        setLastAction('start');
        setIsLoading(true);
        try {
            const response = await fetchWithTimeout(`/interview/start`, { method: 'POST' });
            if (!response.ok) {
                const apiError = await buildApiError(response);
                throw apiError;
            }
            const data = await response.json();
            setSessionId(data.session_id || '');
            setConversation([]);
            setDraftText('');
            setCurrentQuestion(data.first_question || DEFAULT_QUESTION);
            setStep('interview');
        } catch (error) {
            if (error?.type) setTypedError(error.type, error.message);
            else setTypedError('network', '인터뷰 시작 요청에 실패했습니다.');
        } finally {
            setIsLoading(false);
        }
    };

    const sendAnswer = async (userAnswerText) => {
        const normalizedAnswer = userAnswerText.trim();
        if (!normalizedAnswer || isLoading) return false;

        clearError();
        setStatusMessage('');
        setLastAction('submit');
        setIsLoading(true);
        try {
            const response = await fetchWithTimeout(`/interview/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    session_id: sessionId || null,
                    user_text: normalizedAnswer,
                    conversation_history: [],
                }),
            });
            if (!response.ok) {
                const apiError = await buildApiError(response);
                throw apiError;
            }

            const data = await response.json();
            if (!data?.ai_text || !data?.next_question) {
                throw { type: 'server', message: '서버 응답 형식이 올바르지 않습니다.' };
            }

            setSessionId(data.session_id || sessionId);
            setConversation((prev) => [
                ...prev,
                { role: 'user', text: normalizedAnswer },
                { role: 'ai', text: data.ai_text },
            ]);
            setCurrentQuestion(data.next_question);
            if (data.summary_updated) {
                setStatusMessage('대화 요약이 갱신되었습니다.');
            }
            return true;
        } catch (error) {
            if (error?.type) setTypedError(error.type, error.message);
            else setTypedError('network', '답변 전송에 실패했습니다.');
            return false;
        } finally {
            setIsLoading(false);
        }
    };

    const uploadRecordingBlob = async (blob) => {
        setIsTranscribing(true);
        clearError();
        try {
            const formData = new FormData();
            formData.append('file', blob, 'recording.webm');
            const response = await fetchWithTimeout(`/interview/stt`, {
                method: 'POST',
                body: formData,
                timeout: 60000
            });
            if (!response.ok) {
                const apiError = await buildApiError(response);
                throw apiError;
            }
            const data = await response.json();
            return data.text || '';
        } catch (error) {
            if (error?.type) setTypedError(error.type, error.message);
            else setTypedError('network', '음성 인식 요청에 실패했습니다.');
            return null;
        } finally {
            setIsTranscribing(false);
        }
    };

    const readQuestion = async () => {
        clearError();
        try {
            const response = await fetchWithTimeout(`/interview/tts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: currentQuestion }),
            });
            if (!response.ok) {
                const apiError = await buildApiError(response);
                throw apiError;
            }
            const data = await response.json();
            const audio = new Audio(`${import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000'}${data.audio_url}`);
            await audio.play();
        } catch (error) {
            if (error?.type) setTypedError(error.type, error.message);
            else setTypedError('request', '질문 음성 재생에 실패했습니다.');
        }
    };

    const generateDraft = async () => {
        if (!sessionId || isDraftLoading) return;
        clearError();
        setStatusMessage('');
        setIsDraftLoading(true);
        try {
            const response = await fetchWithTimeout(`/interview/draft`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ session_id: sessionId }),
                timeout: 60000
            });
            if (!response.ok) {
                const apiError = await buildApiError(response);
                throw apiError;
            }
            const data = await response.json();
            setDraftText(data.draft || '');
            setStatusMessage('자서전 초안을 생성했습니다.');
        } catch (error) {
            if (error?.type) setTypedError(error.type, error.message);
            else setTypedError('request', '초안 생성에 실패했습니다.');
        } finally {
            setIsDraftLoading(false);
        }
    };

    const handleRetry = async (retryAnswerText = '') => {
        if (isLoading || isTranscribing) return;
        if (lastAction === 'start') return startInterview();
        if (lastAction === 'submit') return sendAnswer(retryAnswerText);
    };

    return {
        step, setStep,
        sessionId,
        conversation,
        currentQuestion,
        isLoading,
        isTranscribing,
        isDraftLoading,
        errorState, clearError,
        statusMessage,
        draftText,
        startInterview,
        sendAnswer,
        uploadRecordingBlob,
        readQuestion,
        generateDraft,
        handleRetry,
    };
}
