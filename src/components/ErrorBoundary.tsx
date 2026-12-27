import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

interface Props {
  children: ReactNode;
  /** Changing this (for example, on navigation) clears the error. */
  resetKey: string;
}

/** Shows a way forward instead of a blank screen when a page fails to render. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Page failed to render:", error, info.componentStack);
  }

  componentDidUpdate(previous: Props) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) {
      this.setState({ failed: false });
    }
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="min-h-screen flex items-center justify-center p-6 bg-background">
        <div role="alert" className="max-w-md text-center space-y-4">
          <h1 className="text-2xl font-bold">This page couldn't be shown</h1>
          <p className="text-muted-foreground">
            Something went wrong while opening it. Try again, or go back to the home page. If it keeps happening, contact the centre.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button onClick={() => window.location.reload()}>Try again</Button>
            <Button variant="outline" asChild><a href="/">Go to home page</a></Button>
          </div>
        </div>
      </main>
    );
  }
}
