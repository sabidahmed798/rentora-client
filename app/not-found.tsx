import Link from "next/link";

const NotFound = () => {
  return (
    <main className="flex min-h-screen items-center justify-center border-t border-slate-200 bg-[#f8fafc] px-4">
      <div className="flex flex-col items-center text-center">
        {/* 404 Number */}
        <h1 className="text-[100px] font-extrabold leading-[1.05] tracking-tight text-indigo-700 sm:text-[112px]">
          404
        </h1>

        {/* Heading */}
        <h2 className="-mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Page not found
        </h2>

        {/* Description */}
        <p className="mt-2 text-[11px] font-normal text-slate-500">
          The page you are looking for does not exist or was moved.
        </p>

        {/* Back to Home Button */}
        <Link
          href="/"
          className="mt-5 flex h-[34px] min-w-[106px] items-center justify-center rounded-lg bg-indigo-700 px-5 text-[11px] font-semibold text-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:bg-indigo-800 hover:shadow-md active:scale-95"
        >
          Back to home
        </Link>
      </div>
    </main>
  );
};

export default NotFound;
