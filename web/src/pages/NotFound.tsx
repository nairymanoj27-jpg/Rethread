import { ButtonLink } from "../components/ui";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md px-4 py-20 text-center">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 text-charcoal-600">The page you are looking for does not exist.</p>
      <ButtonLink to="/" className="mt-6">Go home</ButtonLink>
    </div>
  );
}
