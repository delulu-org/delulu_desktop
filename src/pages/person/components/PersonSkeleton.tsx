import React from 'react';
import './PersonSkeleton.css';

export const PersonSkeleton: React.FC = () => {
    return (
        <div className="person-skeleton-page" aria-busy="true" aria-label="Loading person profile">
            <div className="person-container">
                {/* 1:1 with PersonHeader */}
                <div className="person-hero">
                    <div className="person-skel-item person-portrait-frame" />

                    <div className="person-meta-col">
                        <div className="person-skel-item person-skel-name" />
                        <div className="person-skel-item person-skel-subtitle" />

                        <div className="person-socials">
                            {[0, 1, 2].map((i) => (
                                <div key={i} className="person-skel-item person-skel-social" />
                            ))}
                        </div>

                        <div className="person-skel-bio">
                            <div className="person-skel-item person-skel-line" style={{ width: '92%' }} />
                            <div className="person-skel-item person-skel-line" style={{ width: '86%' }} />
                            <div className="person-skel-item person-skel-line" style={{ width: '64%' }} />
                            <div className="person-skel-item person-skel-readmore" />
                        </div>

                        <div className="person-facts">
                            {[110, 140, 170, 150].map((w, i) => (
                                <div key={i} className="person-skel-item person-skel-fact" style={{ width: `${w}px` }} />
                            ))}
                        </div>
                    </div>
                </div>

                {/* 1:1 with Known For */}
                <div className="person-section">
                    <div className="person-section-head">
                        <div className="person-skel-item person-skel-heading" style={{ width: '112px' }} />
                    </div>
                    <div className="person-credits-grid">
                        {Array.from({ length: 7 }).map((_, i) => (
                            <div key={i} className="person-skel-card">
                                <div className="person-skel-item person-credit-poster-wrap" />
                                <div className="person-skel-item person-skel-card-title" />
                                <div className="person-skel-item person-skel-card-meta" />
                            </div>
                        ))}
                    </div>
                </div>

                {/* 1:1 with All Works */}
                <div className="person-section">
                    <div className="person-section-head">
                        <div className="person-skel-item person-skel-heading" style={{ width: '96px' }} />
                        <div className="person-skel-item person-skel-pills" />
                    </div>
                    <div className="person-credits-grid">
                        {Array.from({ length: 7 }).map((_, i) => (
                            <div key={i} className="person-skel-card">
                                <div className="person-skel-item person-credit-poster-wrap" />
                                <div className="person-skel-item person-skel-card-title" />
                                <div className="person-skel-item person-skel-card-meta" />
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};
