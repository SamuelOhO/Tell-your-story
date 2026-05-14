
import Card from './Card';
import Button from './Button';

function WelcomeScreen({ onStart, isLoading, errorState, onRetry }) {
    return (
        <Card className="welcome-card animate-rise-delay">
            <h2>첫 인터뷰를 시작할까요?</h2>
            <p>
                대화는 세션으로 저장되고, 질문은 음성으로 들을 수 있습니다.
                <br />
                답변이 쌓이면 초안 생성까지 바로 이어집니다.
            </p>
            <div className="welcome-actions">
                <Button onClick={onStart} disabled={isLoading}>
                    {isLoading ? '준비 중...' : '인터뷰 시작'}
                </Button>
            </div>
            {errorState && (
                <div className="feedback error-box">
                    <p>{errorState.message}</p>
                    <Button onClick={onRetry} disabled={isLoading} className="is-ghost">
                        다시 시도
                    </Button>
                </div>
            )}
        </Card>
    );
}

export default WelcomeScreen;
