import { useEffect, useRef, useState } from 'react'
import Button from './components/Button'
import Card from './components/Card'
import Microphone from './components/Microphone'
import WelcomeScreen from './components/WelcomeScreen'
import DraftViewer from './components/DraftViewer'
import { useInterview } from './hooks/useInterview'

function App() {
    const {
        step,
        sessionId,
        conversation,
        currentQuestion,
        isLoading,
        isTranscribing,
        isDraftLoading,
        errorState,
        statusMessage,
        draftText,
        startInterview,
        sendAnswer,
        uploadRecordingBlob,
        readQuestion,
        generateDraft,
        handleRetry,
    } = useInterview()

    const [userAnswer, setUserAnswer] = useState('')
    const [isRecording, setIsRecording] = useState(false)
    const historyContainerRef = useRef(null)
    const mediaRecorderRef = useRef(null)
    const streamRef = useRef(null)
    const chunksRef = useRef([])


    useEffect(() => {
        if (historyContainerRef.current) {
            historyContainerRef.current.scrollTop = historyContainerRef.current.scrollHeight
        }
    }, [conversation])

    const stopStreamTracks = () => {

        if (streamRef.current) {
            streamRef.current.getTracks().forEach((track) => track.stop())
            streamRef.current = null
        }
    }

    const handleStartRecording = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
            streamRef.current = stream

            const recorder = new MediaRecorder(stream)
            mediaRecorderRef.current = recorder
            chunksRef.current = []

            recorder.ondataavailable = (event) => {
                if (event.data.size > 0) chunksRef.current.push(event.data)
            }

            recorder.onstop = async () => {
                const blob = new Blob(chunksRef.current, { type: 'audio/webm' })
                stopStreamTracks()
                if (blob.size > 0) {
                    const text = await uploadRecordingBlob(blob)
                    if (text) {
                        setUserAnswer(text)
                    }
                }
            }

            recorder.start()
            setIsRecording(true)
        } catch (error) {
            console.error('마이크 접근 실패:', error)
            alert('마이크 접근에 실패했습니다. 브라우저 설정을 확인해주세요.')
        }
    }

    const handleStopRecording = () => {
        if (mediaRecorderRef.current && isRecording) {
            mediaRecorderRef.current.stop()
            setIsRecording(false)
        }
    }

    const handleSubmit = async () => {
        const success = await sendAnswer(userAnswer)
        if (success) {
            setUserAnswer('')
        }
    }

    const handleTextareaKeyDown = (event) => {
        if (event.key !== 'Enter' || event.shiftKey) return
        event.preventDefault()
        handleSubmit()
    }

    return (
        <div className="story-app">
            <header className="story-header animate-rise">
                <p className="story-kicker">Oral Memoir Studio</p>
                <h1>Tell Your Story</h1>
                <p>
                    정돈된 인터뷰 흐름으로 기억을 모으고,
                    <br />
                    한 번에 초안까지 생성하세요.
                </p>
            </header>

            <main className="story-main">
                {step === 'welcome' && (
                    <WelcomeScreen
                        onStart={startInterview}
                        isLoading={isLoading}
                        errorState={errorState}
                        onRetry={() => handleRetry()}
                    />
                )}

                {step === 'interview' && (
                    <div className="interview-layout">
                        <Card className="interview-card animate-rise">
                            <div className="question-block">
                                <p className="session-label">Session: {sessionId || 'N/A'}</p>
                                <h2>{currentQuestion}</h2>
                                <Button onClick={readQuestion} className="is-ghost">
                                    질문 음성 듣기
                                </Button>
                            </div>

                            {statusMessage && <p className="feedback status-box">{statusMessage}</p>}

                            {errorState && (
                                <div className="feedback error-box">
                                    <p>{errorState.message}</p>
                                    <Button
                                        onClick={() => handleRetry(userAnswer)}
                                        disabled={isLoading || isTranscribing}
                                        className="is-ghost"
                                    >
                                        다시 시도
                                    </Button>
                                </div>
                            )}

                            <section className="history-section">
                                <div className="section-head">
                                    <h3>Conversation</h3>
                                    <span>{conversation.length} messages</span>
                                </div>
                                {conversation.length === 0 ? (
                                    <p className="empty-text">아직 대화 기록이 없습니다.</p>
                                ) : (
                                    <div ref={historyContainerRef} className="history-list">
                                        {conversation.map((message, index) => {
                                            const isUser = message.role === 'user'
                                            return (
                                                <article
                                                    key={`${message.role}-${index}`}
                                                    className={`msg-row ${isUser ? 'is-user' : 'is-ai'}`}
                                                >
                                                    <p className="msg-author">{isUser ? '나' : 'AI 작가'}</p>
                                                    <p className="msg-text">{message.text}</p>
                                                </article>
                                            )
                                        })}
                                    </div>
                                )}
                            </section>

                            <section className="composer-block">
                                <textarea
                                    className="story-textarea"
                                    rows="4"
                                    placeholder={isTranscribing ? '음성 인식 중...' : '답변을 입력해주세요...'}
                                    value={userAnswer}
                                    onChange={(e) => setUserAnswer(e.target.value)}
                                    onKeyDown={handleTextareaKeyDown}
                                    disabled={isLoading || isTranscribing}
                                />
                                <div className="composer-row">
                                    <p>Enter 전송, Shift+Enter 줄바꿈</p>
                                    <Button
                                        onClick={handleSubmit}
                                        disabled={!userAnswer.trim() || isLoading || isTranscribing}
                                    >
                                        {isLoading ? '생성 중...' : '답변 전송'}
                                    </Button>
                                </div>

                                <div className="voice-block">
                                    <p>{isTranscribing ? '음성 인식 처리 중입니다...' : '마이크로 답변을 입력할 수 있습니다.'}</p>
                                    <Microphone
                                        onStart={handleStartRecording}
                                        onStop={handleStopRecording}
                                        isRecording={isRecording}
                                    />
                                </div>
                            </section>
                        </Card>

                        <DraftViewer
                            draftText={draftText}
                            onGenerate={generateDraft}
                            sessionId={sessionId}
                            isDraftLoading={isDraftLoading}
                        />
                    </div>
                )}
            </main>
        </div>
    )
}

export default App
