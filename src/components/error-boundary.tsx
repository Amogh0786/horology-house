"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

interface SectionErrorBoundaryProps {
  children: ReactNode;
  sectionTitle?: string;
}

interface SectionErrorBoundaryState {
  hasError: boolean;
}

export class SectionErrorBoundary extends Component<
  SectionErrorBoundaryProps,
  SectionErrorBoundaryState
> {
  constructor(props: SectionErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): SectionErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Avoid dumping raw stack traces or internal IDs to UI.
  }

  private handleReset = (): void => {
    this.setState({ hasError: false });
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="rounded-sm border border-border bg-card px-6 py-10 text-center"
        >
          <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
            Section Unavailable
          </p>
          <h2 className="mt-2 font-serif text-xl font-normal text-foreground">
            {this.props.sectionTitle ?? "Unable to display this content"}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            An unexpected interruption occurred while rendering this section. Please try again.
          </p>
          <div className="mt-5">
            <Button variant="outline" size="sm" onClick={this.handleReset}>
              Retry Section
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
