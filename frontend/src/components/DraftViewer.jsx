
import Card from './Card';
import Button from './Button';

function DraftViewer({ draftText, onGenerate, sessionId, isDraftLoading }) {
    return (
        <Card className="draft-card animate-rise-delay">
            <div className="draft-head">
                <h3>Autobiography Draft</h3>
                <Button
                    onClick={onGenerate}
                    disabled={!sessionId || isDraftLoading}
                    className="is-dark"
                >
                    {isDraftLoading ? '생성 중...' : '초안 생성'}
                </Button>
            </div>
            {draftText ? (
                <pre className="draft-text">{draftText}</pre>
            ) : (
                <p className="empty-text">아직 생성된 초안이 없습니다.</p>
            )}
        </Card>
    );
}

export default DraftViewer;
